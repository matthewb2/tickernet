package kr.tickernet.api.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
public class TimeZoneConfig {

    @Bean
    public Clock utcClock() {
        return Clock.systemUTC();
    }
}
