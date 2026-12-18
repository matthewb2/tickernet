package kr.tickernet.api.user.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Map;

public final class UserDtos {
    private UserDtos() {}

    // ---------- Requests ----------

    public record CreateUserRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank @Size(max = 100) String name,
            String phone,
            String address,
            String image,
            Map<String, Object> extra
    ) {}

    public record OAuthSignupRequest(
            String loginType,
            @Email String email,
            @NotBlank @Size(max = 100) String name,
            String image,
            Map<String, Object> extra
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record LoginWithRequest(
            @NotBlank String providerAccountId
    ) {}

    public record GoogleLoginRequest(
            @NotBlank String credential
    ) {}

    // ---------- Responses ----------

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record UserItem(
            @JsonProperty("_id") Long id,
            String email,
            String name,
            String type,
            String loginType,
            String phone,
            String address,
            String image,
            Map<String, Object> extra,
            String createdAt,
            String updatedAt,
            Integer notifications,
            TokenDto token
    ) {}

    public record TokenDto(
            String accessToken,
            String refreshToken
    ) {}

    public record UserListResponse(
            int ok,
            List<UserItem> item,
            Pagination pagination
    ) {}

    public record Pagination(
            int page,
            int limit,
            long total,
            int totalPages
    ) {}

    public record UserSingleResponse(
            int ok,
            UserItem item
    ) {}

    public record SimpleOkResponse(
            int ok,
            Object item
    ) {}
}
