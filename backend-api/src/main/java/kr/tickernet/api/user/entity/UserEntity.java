package kr.tickernet.api.user.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_name", columnList = "name"),
        @Index(name = "idx_users_phone", columnList = "phone")
})
public class UserEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String email;

    @Column(length = 255)
    private String password;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 20)
    private String type = "user";

    @Column(name = "login_type", nullable = false, length = 30)
    private String loginType = "email";

    @Column(length = 30)
    private String phone;

    @Column(length = 500)
    private String address;

    @Column(length = 1000)
    private String image;

    @Column(name = "provider_account_id", length = 255)
    private String providerAccountId;

    @Column(name = "extra_json", columnDefinition = "TEXT")
    private String extraJson;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public static UserEntity createEmailUser(String email, String encodedPassword, String name,
                                             String phone, String address, String image, String extraJson, Instant now) {
        UserEntity u = new UserEntity();
        u.email = email;
        u.password = encodedPassword;
        u.name = name;
        u.type = "user";
        u.loginType = "email";
        u.phone = phone;
        u.address = address;
        u.image = image;
        u.extraJson = extraJson;
        u.createdAt = now;
        u.updatedAt = now;
        return u;
    }

    public static UserEntity createOAuthUser(String loginType, String email, String name,
                                             String image, String extraJson, String providerAccountId, Instant now) {
        UserEntity u = new UserEntity();
        u.email = email;
        u.name = name;
        u.type = "user";
        u.loginType = (loginType == null || loginType.isBlank()) ? "oauth" : loginType;
        u.image = image;
        u.extraJson = extraJson;
        u.providerAccountId = providerAccountId;
        u.createdAt = now;
        u.updatedAt = now;
        return u;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
