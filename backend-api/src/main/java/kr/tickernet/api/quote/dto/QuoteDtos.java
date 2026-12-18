package kr.tickernet.api.quote.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class QuoteDtos {
    private QuoteDtos() {}

    public record SubscribeRequest(
            @NotBlank @Size(max = 20) String symbol,
            @Size(max = 20) String market
    ) {}

    public record QuoteMessage(
            String symbol,
            String market,
            String trId,
            String price,
            String changeRate,
            String changeSign,
            String volume,
            String time,
            String raw
    ) {}

    public record QuoteStatus(
            String symbol,
            String market,
            boolean subscribed,
            boolean connected,
            QuoteMessage latest
    ) {}
}
