package kr.tickernet.api.notification.service;

import kr.tickernet.api.notification.dto.NotificationDtos;
import kr.tickernet.api.notification.entity.NotificationEntity;
import kr.tickernet.api.notification.repository.NotificationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
public class NotificationService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final NotificationRepository notificationRepository;
    private final Clock utcClock;

    public NotificationService(NotificationRepository notificationRepository, Clock utcClock) {
        this.notificationRepository = notificationRepository;
        this.utcClock = utcClock;
    }

    @Transactional
    public NotificationEntity create(Long recipientId, Long actorId, String type, String title, String body, String targetUrl) {
        Instant now = Instant.now(utcClock);
        NotificationEntity n = NotificationEntity.create(
                recipientId,
                actorId,
                (type == null || type.isBlank()) ? "message" : type.trim(),
                title == null ? "" : title.trim(),
                abbreviate(body, 500),
                targetUrl,
                now
        );
        return notificationRepository.save(n);
    }

    @Transactional
    public void sendMessageAlert(Long recipientId, Long senderId, String preview, String targetUrl) {
        create(recipientId, senderId, "message", "새 메시지가 도착했습니다", abbreviate(preview, 80), targetUrl);
    }

    @Transactional(readOnly = true)
    public NotificationDtos.NotificationSummaryResponse getSummary(Long userId) {
        long unreadCount = notificationRepository.countByUserIdAndReadFalse(userId);
        List<NotificationDtos.NotificationItem> items = notificationRepository
                .findTop15ByUserIdOrderByIdDesc(userId)
                .stream()
                .map(this::toDto)
                .toList();
        return new NotificationDtos.NotificationSummaryResponse(unreadCount, items);
    }

    @Transactional
    public long markRead(Long userId, Long notificationId) {
        notificationRepository.markRead(notificationId, userId, Instant.now(utcClock));
        return notificationRepository.countByUserIdAndReadFalse(userId);
    }

    @Transactional
    public long markAllRead(Long userId) {
        notificationRepository.markAllRead(userId, Instant.now(utcClock));
        return notificationRepository.countByUserIdAndReadFalse(userId);
    }

    private NotificationDtos.NotificationItem toDto(NotificationEntity n) {
        String createdAt = n.getCreatedAt() == null ? null : FMT.format(n.getCreatedAt().atZone(KST));
        return new NotificationDtos.NotificationItem(
                n.getId(),
                n.getType(),
                n.getTitle(),
                n.getBody(),
                n.getTargetUrl(),
                n.isRead(),
                createdAt
        );
    }

    private String abbreviate(String value, int max) {
        if (value == null) return null;
        String v = value.trim();
        if (v.length() <= max) return v;
        return v.substring(0, Math.max(0, max - 1)) + "…";
    }
}
