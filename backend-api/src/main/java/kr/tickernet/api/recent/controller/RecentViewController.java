package kr.tickernet.api.recent.controller;

import jakarta.validation.Valid;
import kr.tickernet.api.common.api.ApiResponse;
import kr.tickernet.api.recent.dto.RecentViewDtos;
import kr.tickernet.api.recent.service.RecentViewService;
import kr.tickernet.api.user.security.AuthContext;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/recent-views")
public class RecentViewController {

    private final RecentViewService recentViewService;
    private final AuthContext authContext;

    public RecentViewController(RecentViewService recentViewService, AuthContext authContext) {
        this.recentViewService = recentViewService;
        this.authContext = authContext;
    }

    @PostMapping
    public ApiResponse<Map<String, Object>> save(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody RecentViewDtos.SaveRecentViewRequest request
    ) {
        Long userId = authContext.requireUserId(authorization);
        recentViewService.save(userId, request);
        return ApiResponse.ok(Map.of("saved", true));
    }

    @GetMapping
    public ApiResponse<RecentViewDtos.RecentViewListResponse> list(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam(defaultValue = "10") int limit
    ) {
        Long userId = authContext.requireUserId(authorization);
        return ApiResponse.ok(recentViewService.list(userId, limit));
    }
}
