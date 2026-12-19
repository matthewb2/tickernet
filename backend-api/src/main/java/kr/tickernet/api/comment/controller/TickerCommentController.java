package kr.tickernet.api.comment.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import kr.tickernet.api.comment.dto.CommentDtos;
import kr.tickernet.api.comment.service.TickerCommentService;
import kr.tickernet.api.common.api.ApiResponse;
import kr.tickernet.api.user.security.AuthContext;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Comments", description = "종목 토론/질문/답글 API")
@RestController
@RequestMapping("/api/comments")
public class TickerCommentController {

    private final TickerCommentService commentService;
    private final AuthContext authContext;

    public TickerCommentController(TickerCommentService commentService, AuthContext authContext) {
        this.commentService = commentService;
        this.authContext = authContext;
    }

    @Operation(summary = "종목 댓글/답글 목록 조회", description = "symbol+market 기준으로 댓글과 답글을 시간순으로 조회합니다.")
    @GetMapping
    public ApiResponse<CommentDtos.CommentListResponse> list(
            @Parameter(description = "종목 심볼", example = "053800") @RequestParam String symbol,
            @Parameter(description = "시장 (KOSPI/KOSDAQ/US/CRYPTO)", example = "KOSDAQ") @RequestParam(required = false, defaultValue = "") String market
    ) {
        return ApiResponse.ok(commentService.list(symbol, market));
    }

    @Operation(summary = "댓글/답글 작성", description = "로그인 사용자가 질문/댓글/답글을 작성합니다. parentId가 있으면 답글입니다. role=AI로 AI 답변을 질문 글의 답글로 저장할 수 있습니다.")
    @SecurityRequirement(name = "bearerAuth")
    @PostMapping
    public ApiResponse<CommentDtos.CommentItem> create(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody CommentDtos.CreateCommentRequest request
    ) {
        Long userId = authContext.requireUserId(authorization);
        return ApiResponse.ok(commentService.create(userId, request));
    }
}
