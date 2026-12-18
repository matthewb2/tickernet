package kr.tickernet.api.returns.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "holder_returns", indexes = {
        @Index(name = "idx_holder_returns_symbol", columnList = "symbol"),
        @Index(name = "idx_holder_returns_symbol_created_at", columnList = "symbol, created_at")
})
public class HolderReturnEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String symbol;

    @Column(name = "return_rate", nullable = false, precision = 10, scale = 2)
    private BigDecimal returnRate;

    @Column(length = 50)
    private String nickname;

    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false, length = 20)
    private String stage = "STAGE1";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public static HolderReturnEntity create(String symbol, BigDecimal returnRate, String nickname, Long userId, Instant now) {
        HolderReturnEntity e = new HolderReturnEntity();
        e.symbol = symbol;
        e.returnRate = returnRate;
        e.nickname = nickname;
        e.userId = userId;
        e.stage = "STAGE1";
        e.createdAt = now;
        return e;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
        if (stage == null || stage.isBlank()) stage = "STAGE1";
    }
}
