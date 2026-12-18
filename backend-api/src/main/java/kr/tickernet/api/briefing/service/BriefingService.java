package kr.tickernet.api.briefing.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import kr.tickernet.api.briefing.config.GroqProperties;
import kr.tickernet.api.briefing.dto.BriefingDtos;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

@Service
public class BriefingService {

    private static final Logger log = LoggerFactory.getLogger(BriefingService.class);
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'KST'");

    private final GroqProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public BriefingService(GroqProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public BriefingDtos.BriefingResponse generate(String symbol, String name, String market, String price, String changeRate) {
        if (!properties.isConfigured()) {
            throw new IllegalStateException("GROQ_API_KEY가 설정되지 않았습니다.");
        }

        String safeSymbol = symbol == null ? "" : symbol.trim();
        String safeName = (name == null || name.isBlank()) ? safeSymbol : name.trim();
        String safeMarket = market == null ? "" : market.trim();
        String safePrice = (price == null || price.isBlank()) ? "정보 없음" : price.trim();
        String safeChange = (changeRate == null || changeRate.isBlank()) ? "정보 없음" : changeRate.trim();

        try {
            ObjectNode body = objectMapper.createObjectNode();
            body.put("model", properties.model());
            body.put("temperature", 0.3);

            ArrayNode messages = body.putArray("messages");
            messages.addObject()
                    .put("role", "system")
                    .put("content", "너는 한국 주식/미국주식/코인 시황을 짧게 설명하는 금융 브리핑 도우미다. " +
                            "확실하지 않은 내용은 단정하지 말고 '가능성', '관찰됨' 같은 표현을 사용한다. " +
                            "반드시 JSON 객체로만 답하고 키는 headline, summary 두 개만 사용한다. " +
                            "headline은 1문장, summary는 2~3문장 이내 한국어로 작성한다.");

            messages.addObject()
                    .put("role", "user")
                    .put("content", "다음 종목의 실시간 원인 브리핑을 작성해줘.\n" +
                            "종목명: " + safeName + "\n" +
                            "심볼: " + safeSymbol + "\n" +
                            "시장: " + safeMarket + "\n" +
                            "현재가: " + safePrice + "\n" +
                            "등락률: " + safeChange + "\n" +
                            "요구사항: 현재 등락률/시장 맥락을 바탕으로 투자자가 이해하기 쉬운 원인 브리핑을 작성하되, 추측성 정보는 단정하지 말 것.");

            ObjectNode responseFormat = body.putObject("response_format");
            responseFormat.put("type", "json_object");

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(properties.baseUrl() + "/chat/completions"))
                    .timeout(Duration.ofSeconds(30))
                    .header("Authorization", "Bearer " + properties.apiKey())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Groq API 실패 status={}, body={}", response.statusCode(), response.body());
                throw new IllegalStateException("AI 브리핑 생성에 실패했습니다. (status=" + response.statusCode() + ")");
            }

            JsonNode root = objectMapper.readTree(response.body());
            String content = root.path("choices").path(0).path("message").path("content").asText("");
            if (content.isBlank()) {
                throw new IllegalStateException("AI 브리핑 응답이 비어 있습니다.");
            }

            String headline;
            String summary;
            try {
                JsonNode parsed = objectMapper.readTree(content);
                headline = parsed.path("headline").asText("").trim();
                summary = parsed.path("summary").asText("").trim();
            } catch (Exception parseEx) {
                // JSON 파싱 실패 시 전체 텍스트를 summary로 사용
                headline = safeName + " 시황 브리핑";
                summary = content.trim();
            }

            if (headline.isBlank()) headline = safeName + " 시황 브리핑";
            if (summary.isBlank()) summary = "현재 시세 기준으로 변동 요인을 확인 중입니다.";

            String updatedAt = ZonedDateTime.now(KST).format(FMT);
            System.out.println("[GROQ BRIEFING] symbol=" + safeSymbol + " headline=" + headline);
            log.info("[GROQ BRIEFING] symbol={} headline={}", safeSymbol, headline);

            return new BriefingDtos.BriefingResponse(
                    safeSymbol,
                    safeName,
                    safeMarket,
                    headline,
                    summary,
                    updatedAt,
                    "groq"
            );
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            log.error("Groq 브리핑 생성 오류", e);
            throw new IllegalStateException("AI 브리핑 생성 중 오류가 발생했습니다.", e);
        }
    }
}
