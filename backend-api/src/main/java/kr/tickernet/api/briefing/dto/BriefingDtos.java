package kr.tickernet.api.briefing.dto;

public final class BriefingDtos {
    private BriefingDtos() {}

    public record BriefingResponse(
            String symbol,
            String name,
            String market,
            String headline,
            String summary,
            String updatedAtKst,
            String source
    ) {}
}
