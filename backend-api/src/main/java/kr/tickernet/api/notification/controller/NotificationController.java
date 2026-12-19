package kr.tickernet.api.notification.controller;

import kr.tickernet.api.common.api.ApiResponse;
import kr.tickernet.api.notification.dto.NotificationDtos;
import kr.tickernet.api.notification.service.NotificationService;
import kr.tickernet.api.user.security.AuthContext;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final AuthContext authContext;

    public NotificationController(NotificationService notificationService, AuthContext authContext) {
        this.notificationService = notificationService;
        this.authContext = authContext;
    }

    @GetMapping("/summary")
    public ApiResponse<NotificationDtos.NotificationSummaryResponse> summary(
            @RequestHeader(value = "Authorization", required = false) String authorization
    ) {
        Long userId = authContext.requireUserId(authorization);
        return ApiResponse.ok(notificationService.getSummary(userId));
    }

    @PostMapping("/{id}/read")
    public ApiResponse<NotificationDtos.UnreadCountResponse> markRead(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long id
    ) {
        Long userId = authContext.requireUserId(authorization);
        long unreadCount = notificationService.markRead(userId, id);
        return ApiResponse.ok(new NotificationDtos.UnreadCountResponse(unreadCount));
    }

    @PostMapping("/read-all")
    public ApiResponse<NotificationDtos.UnreadCountResponse> markAllRead(
            @RequestHeader(value = "Authorization", required = false) String authorization
    ) {
        Long userId = authContext.requireUserId(authorization);
        long unreadCount = notificationService.markAllRead(userId);
        return ApiResponse.ok(new NotificationDtos.UnreadCountResponse(unreadCount));
    }

    @PostMapping
    public ApiResponse<Map<String, Object>> create(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody NotificationDtos.CreateNotificationRequest request
    ) {
        Long actorId = authContext.requireUserId(authorization);
        Long recipientId = request.recipientId() != null ? request.recipientId() : actorId;
        var saved = notificationService.create(
                recipientId,
                actorId,
                request.type(),
                request.title(),
                request.body(),
                request.targetUrl()
        );
        return ApiResponse.ok(Map.of("id", saved.getId(), "unreadCount", notificationService.getSummary(recipientId).unreadCount()));
    }
}
