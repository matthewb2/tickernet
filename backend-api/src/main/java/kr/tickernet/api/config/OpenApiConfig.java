package kr.tickernet.api.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI tickerNetOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("TickerNet API")
                        .description("TickerNet 회원/수익률/브리핑 백엔드 API")
                        .version("v1"));
    }
}
