package kr.tickernet.api.recent.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "recent_views",
        uniqueConstraints = @UniqueConstraint(name = "uk_recent_views_user_symbol", columnNames = {"user_id", "symbol"}),
        indexes = @Index(name = "idx_recent_views_user_viewed_at", columnList = "user_id, viewed_at"))
public class RecentViewEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 20)
    private String symbol;

    @Column(length = 20)
    private String market;

    @Column(length = 100)
    private String name;

    @Column(name = "viewed_at", nullable = false)
    private Instant viewedAt;

    public static RecentViewEntity create(Long userId, String symbol, String market, String name, Instant now) {
        RecentViewEntity e = new RecentViewEntity();
        e.userId = userId;
        e.symbol = symbol;
        e.market = market;
        e.name = name;
        e.viewedAt = now;
        return e;
    }

    public void touch(String market, String name, Instant now) {
        if (market != null && !market.isBlank()) this.market = market;
        if (name != null && !name.isBlank()) this.name = name;
        this.viewedAt = now;
    }
}
