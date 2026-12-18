package kr.tickernet.api.returns.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public final class ReturnDtos {
    private ReturnDtos() {}

    public record CreateReturnRequest(
            @NotBlank @Size(max = 20) String symbol,
            @NotNull @DecimalMin(value = "-1000.0") @DecimalMax(value = "1000.0") BigDecimal returnRate,
            @Size(max = 50) String nickname,
            Long userId
    ) {}

    public record ReturnItem(
            Long id,
            String symbol,
            BigDecimal returnRate,
            String nickname,
            String stage,
            String createdAt
    ) {}

    public record ReturnBucket(
            String label,
            double percentage,
            double minRate,
            double maxRate,
            long count
    ) {}

    public record ReturnSummary(
            String symbol,
            long totalCount,
            BigDecimal avgHolderReturn,
            List<ReturnBucket> buckets
    ) {}

    public record CreateReturnResponse(
            ReturnItem item,
            ReturnSummary summary
    ) {}
}
