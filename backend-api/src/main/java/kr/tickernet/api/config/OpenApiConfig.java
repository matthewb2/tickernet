package kr.tickernet.api.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI tickernetOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("TickerNet API")
                        .version("v1")
                        .description("TickerNet 백엔드 API 문서 (회원, 시세, AI 브리핑, 댓글/답글, 알림, 최근 조회, 수익률)"))
                .components(new Components().addSecuritySchemes(
                        "bearerAuth",
                        new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")
                ));
    }
}
