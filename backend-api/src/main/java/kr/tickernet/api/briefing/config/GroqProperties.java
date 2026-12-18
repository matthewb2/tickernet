package kr.tickernet.api.briefing.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickernet.groq")
public record GroqProperties(
        String apiKey,
        String model,
        String baseUrl
) {
    public GroqProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://api.groq.com/openai/v1";
        }
        if (model == null || model.isBlank()) {
            model = "llama-3.1-8b-instant";
        }
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }
}
