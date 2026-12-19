package kr.tickernet.api.notification.dto;

import java.util.List;

public final class NotificationDtos {
    private NotificationDtos() {}

    public record NotificationItem(
            Long id,
            String type,
            String title,
            String body,
            String targetUrl,
            boolean read,
            String createdAt
    ) {}

    public record NotificationSummaryResponse(
            long unreadCount,
            List<NotificationItem> items
    ) {}

    public record UnreadCountResponse(
            long unreadCount
    ) {}

    public record CreateNotificationRequest(
            Long recipientId,
            Long actorId,
            String type,
            String title,
            String body,
            String targetUrl
    ) {}
}
