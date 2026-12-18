package kr.tickernet.api.quote.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import kr.tickernet.api.quote.config.KisProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

@Service
public class KisAuthService {

    private static final Logger log = LoggerFactory.getLogger(KisAuthService.class);

    private final KisProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public KisAuthService(KisProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public String issueApprovalKey() {
        if (!properties.isConfigured()) {
            throw new IllegalStateException("KIS API 설정이 없습니다. KIS_APP_KEY / KIS_APP_SECRET 환경변수를 확인하세요.");
        }

        try {
            Map<String, String> body = Map.of(
                    "grant_type", "client_credentials",
                    "appkey", properties.appKey(),
                    "secretkey", properties.appSecret()
            );

            String json = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(properties.baseUrl() + "/oauth2/Approval"))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json; charset=utf-8")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("KIS approval key 발급 실패 status={}, body={}", response.statusCode(), response.body());
                throw new IllegalStateException("KIS approval key 발급에 실패했습니다. (status=" + response.statusCode() + ")");
            }

            Map<String, Object> result = objectMapper.readValue(response.body(), new TypeReference<>() {});
            Object approvalKey = result.get("approval_key");
            if (approvalKey == null || String.valueOf(approvalKey).isBlank()) {
                log.error("KIS approval key 응답에 approval_key가 없습니다. body={}", response.body());
                throw new IllegalStateException("KIS approval key 응답이 올바르지 않습니다.");
            }

            return String.valueOf(approvalKey);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            log.error("KIS approval key 발급 중 오류", e);
            throw new IllegalStateException("KIS approval key 발급 중 오류가 발생했습니다.", e);
        }
    }
}
