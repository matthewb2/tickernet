package kr.tickernet.api.quote.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickernet.kis")
public record KisProperties(
        String appKey,
        String appSecret,
        String baseUrl,
        String wsUrl,
        String custType
) {
    public KisProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://openapi.koreainvestment.com:9443";
        }
        if (wsUrl == null || wsUrl.isBlank()) {
            wsUrl = "ws://ops.koreainvestment.com:21000";
        }
        if (custType == null || custType.isBlank()) {
            custType = "P";
        }
    }

    public boolean isConfigured() {
        return appKey != null && !appKey.isBlank() && appSecret != null && !appSecret.isBlank();
    }
}
