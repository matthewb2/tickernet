package kr.tickernet.api.comment.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "ticker_comments", indexes = {
        @Index(name = "idx_ticker_comments_symbol_created", columnList = "symbol, market, created_at, id")
})
public class TickerCommentEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 32)
    private String symbol;

    @Column(nullable = false, length = 16)
    private String market;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "parent_id")
    private Long parentId;

    @Column(name = "author_name", nullable = false, length = 60)
    private String authorName;

    @Column(nullable = false, length = 20)
    private String role;

    @Column(name = "return_rate")
    private Double returnRate;

    @Column(nullable = false, length = 2000)
    private String content;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public static TickerCommentEntity create(
            String symbol,
            String market,
            Long userId,
            Long parentId,
            String authorName,
            String role,
            Double returnRate,
            String content,
            Instant now
    ) {
        TickerCommentEntity e = new TickerCommentEntity();
        e.symbol = symbol;
        e.market = market;
        e.userId = userId;
        e.parentId = parentId;
        e.authorName = authorName;
        e.role = role;
        e.returnRate = returnRate;
        e.content = content;
        e.createdAt = now;
        return e;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
        if (role == null || role.isBlank()) role = "USER";
    }
}
