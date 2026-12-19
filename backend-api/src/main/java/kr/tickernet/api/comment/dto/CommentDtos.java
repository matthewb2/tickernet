package kr.tickernet.api.comment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class CommentDtos {
    private CommentDtos() {}

    public record CommentItem(
            Long id,
            Long parentId,
            String symbol,
            String market,
            String authorName,
            String role,
            Double returnRate,
            String content,
            String createdAt
    ) {}

    public record CommentListResponse(
            List<CommentItem> items
    ) {}

    public record CreateCommentRequest(
            @NotBlank(message = "symbol은 필수입니다.")
            String symbol,
            String market,
            Long parentId,
            @NotBlank(message = "내용은 필수입니다.")
            @Size(max = 2000, message = "내용은 2000자 이하여야 합니다.")
            String content,
            Double returnRate,
            String role,
            String authorName
    ) {}
}
