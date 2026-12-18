package kr.tickernet.api.recent.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class RecentViewDtos {
    private RecentViewDtos() {}

    public record SaveRecentViewRequest(
            @NotBlank @Size(max = 20) String symbol,
            @Size(max = 20) String market,
            @Size(max = 100) String name
    ) {}

    public record RecentViewItem(
            String symbol,
            String market,
            String name,
            String viewedAt
    ) {}

    public record RecentViewListResponse(
            List<RecentViewItem> items
    ) {}
}
