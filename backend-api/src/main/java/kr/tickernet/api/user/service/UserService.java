package kr.tickernet.api.user.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import kr.tickernet.api.user.dto.UserDtos;
import kr.tickernet.api.user.entity.UserEntity;
import kr.tickernet.api.user.repository.UserRepository;
import kr.tickernet.api.user.security.JwtTokenProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class UserService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final ObjectMapper objectMapper;
    private final Clock utcClock;
    private final String googleClientId;
    private final HttpClient httpClient;

    public UserService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtTokenProvider jwtTokenProvider,
                       ObjectMapper objectMapper,
                       Clock utcClock,
                       @Value("${tickernet.oauth.google.client-id:}") String googleClientId) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.objectMapper = objectMapper;
        this.utcClock = utcClock;
        this.googleClientId = googleClientId == null ? "" : googleClientId.trim();
        this.httpClient = HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(5)).build();
    }

    @Transactional(readOnly = true)
    public UserDtos.UserListResponse list(Long id, String email, String name, String phone,
                                          String type, String address, String custom,
                                          int page, int limit, String sort) {
        int safePage = Math.max(1, page);
        int safeLimit = Math.min(Math.max(1, limit), 100);
        Pageable pageable = PageRequest.of(safePage - 1, safeLimit, resolveSort(sort));

        Specification<UserEntity> spec = Specification.where(null);
        if (id != null) spec = spec.and((root, q, cb) -> cb.equal(root.get("id"), id));
        if (hasText(email)) spec = spec.and((root, q, cb) -> cb.like(root.get("email"), "%" + email + "%"));
        if (hasText(name)) spec = spec.and((root, q, cb) -> cb.like(root.get("name"), "%" + name + "%"));
        if (hasText(phone)) spec = spec.and((root, q, cb) -> cb.like(root.get("phone"), "%" + phone + "%"));
        if (hasText(type)) spec = spec.and((root, q, cb) -> cb.equal(root.get("type"), type));
        if (hasText(address)) spec = spec.and((root, q, cb) -> cb.like(root.get("address"), "%" + address + "%"));
        if (hasText(custom)) spec = spec.and((root, q, cb) -> cb.like(root.get("extraJson"), "%" + custom + "%"));

        Page<UserEntity> result = userRepository.findAll(spec, pageable);
        List<UserDtos.UserItem> items = result.getContent().stream().map(this::toItem).toList();
        int totalPages = result.getTotalPages() == 0 ? 1 : result.getTotalPages();

        return new UserDtos.UserListResponse(
                1,
                items,
                new UserDtos.Pagination(safePage, safeLimit, result.getTotalElements(), totalPages)
        );
    }

    @Transactional
    public UserDtos.UserSingleResponse create(UserDtos.CreateUserRequest req) {
        if (userRepository.existsByEmailAndLoginType(req.email(), "email")) {
            throw new UserApiException(409, "이미 등록된 이메일입니다.");
        }
        Instant now = Instant.now(utcClock);
        UserEntity user = UserEntity.createEmailUser(
                req.email(),
                passwordEncoder.encode(req.password()),
                req.name(),
                req.phone(),
                req.address(),
                req.image(),
                toJson(req.extra()),
                now
        );
        userRepository.save(user);
        return new UserDtos.UserSingleResponse(1, toItem(user));
    }

    @Transactional
    public UserDtos.UserSingleResponse signupOauth(UserDtos.OAuthSignupRequest req) {
        String loginType = hasText(req.loginType()) ? req.loginType() : "oauth";
        String email = hasText(req.email()) ? req.email() : (loginType + "_" + UUID.randomUUID() + "@oauth.local");

        Optional<UserEntity> existing = userRepository.findByEmailAndLoginType(email, loginType);
        if (existing.isPresent()) {
            return new UserDtos.UserSingleResponse(1, toItem(existing.get()));
        }

        Instant now = Instant.now(utcClock);
        UserEntity user = UserEntity.createOAuthUser(
                loginType,
                email,
                req.name(),
                req.image(),
                toJson(req.extra()),
                null,
                now
        );
        userRepository.save(user);
        return new UserDtos.UserSingleResponse(1, toItem(user));
    }

    @Transactional(readOnly = true)
    public UserDtos.UserSingleResponse login(UserDtos.LoginRequest req, String expiresIn) {
        UserEntity user = userRepository.findByEmailAndLoginType(req.email(), "email")
                .or(() -> userRepository.findByEmail(req.email()))
                .orElseThrow(() -> new UserApiException(401, "이메일 또는 비밀번호가 올바르지 않습니다."));

        if (user.getPassword() == null || !passwordEncoder.matches(req.password(), user.getPassword())) {
            throw new UserApiException(401, "이메일 또는 비밀번호가 올바르지 않습니다.");
        }

        UserDtos.TokenDto token = issueTokens(user);
        UserDtos.UserItem item = toItemWithAuth(user, 0, token);
        return new UserDtos.UserSingleResponse(1, item);
    }

    @Transactional
    public Map<String, Object> loginWith(UserDtos.LoginWithRequest req) {
        UserEntity user = userRepository.findByProviderAccountId(req.providerAccountId())
                .orElseThrow(() -> new UserApiException(404, "사용자를 찾을 수 없습니다."));

        UserDtos.TokenDto token = issueTokens(user);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("_id", user.getId());
        res.put("type", user.getType());
        res.put("loginType", user.getLoginType());
        res.put("name", user.getName());
        res.put("email", user.getEmail());
        res.put("image", user.getImage());
        res.put("extra", fromJson(user.getExtraJson()));
        res.put("createdAt", formatTime(user.getCreatedAt()));
        res.put("updatedAt", formatTime(user.getUpdatedAt()));
        res.put("notifications", 0);
        res.put("token", Map.of("accessToken", token.accessToken(), "refreshToken", token.refreshToken()));
        return res;
    }

    @Transactional
    public UserDtos.UserSingleResponse loginWithGoogle(UserDtos.GoogleLoginRequest req) {
        Map<String, Object> payload = verifyGoogleCredential(req.credential());

        String sub = asString(payload.get("sub"));
        if (!hasText(sub)) {
            throw new UserApiException(401, "Google 인증 정보가 올바르지 않습니다.");
        }

        if (hasText(googleClientId)) {
            String aud = asString(payload.get("aud"));
            if (!googleClientId.equals(aud)) {
                throw new UserApiException(401, "Google 클라이언트 ID가 일치하지 않습니다.");
            }
        }

        String email = asString(payload.get("email"));
        String emailVerified = asString(payload.get("email_verified"));
        if (hasText(email) && emailVerified != null && !"true".equalsIgnoreCase(emailVerified)) {
            throw new UserApiException(401, "Google 이메일 인증이 필요합니다.");
        }
        if (!hasText(email)) {
            email = "google_" + sub + "@google.local";
        }

        String name = asString(payload.get("name"));
        if (!hasText(name)) {
            String given = asString(payload.get("given_name"));
            String family = asString(payload.get("family_name"));
            name = ((family == null ? "" : family) + (given == null ? "" : given)).trim();
        }
        if (!hasText(name)) {
            name = email.contains("@") ? email.substring(0, email.indexOf('@')) : "Google User";
        }
        final String resolvedEmail = email;
        final String resolvedName = name;
        final String resolvedPicture = asString(payload.get("picture"));

        Instant now = Instant.now(utcClock);
        UserEntity user = userRepository.findByProviderAccountId(sub)
                .or(() -> userRepository.findByEmailAndLoginType(resolvedEmail, "google"))
                .orElseGet(() -> {
                    UserEntity created = UserEntity.createOAuthUser(
                            "google",
                            resolvedEmail,
                            resolvedName,
                            resolvedPicture,
                            null,
                            sub,
                            now
                    );
                    return userRepository.save(created);
                });

        UserDtos.TokenDto token = issueTokens(user);
        return new UserDtos.UserSingleResponse(1, toItemWithAuth(user, 0, token));
    }

    private Map<String, Object> verifyGoogleCredential(String credential) {
        if (!hasText(credential)) {
            throw new UserApiException(400, "Google credential이 필요합니다.");
        }
        try {
            String url = "https://oauth2.googleapis.com/tokeninfo?id_token=" +
                    URLEncoder.encode(credential, StandardCharsets.UTF_8);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .GET()
                    .timeout(java.time.Duration.ofSeconds(5))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new UserApiException(401, "Google 로그인 검증에 실패했습니다.");
            }
            return objectMapper.readValue(response.body(), new TypeReference<>() {});
        } catch (UserApiException e) {
            throw e;
        } catch (Exception e) {
            throw new UserApiException(401, "Google 로그인 검증에 실패했습니다.");
        }
    }

    private String asString(Object value) {
        if (value == null) return null;
        String s = String.valueOf(value).trim();
        return s.isEmpty() ? null : s;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> findByName(String name, String email) {
        if (!hasText(name)) {
            throw new UserApiException(400, "name은 필수입니다.");
        }
        Specification<UserEntity> spec = (root, q, cb) -> cb.equal(root.get("name"), name);
        if (hasText(email)) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("email"), email));
        }
        List<UserEntity> users = userRepository.findAll(spec, PageRequest.of(0, 1)).getContent();
        if (users.isEmpty()) {
            throw new UserApiException(404, "사용자를 찾을 수 없습니다.");
        }
        UserEntity user = users.get(0);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("ok", 1);
        res.put("item", Map.of(
                "_id", user.getId(),
                "name", user.getName(),
                "email", user.getEmail()
        ));
        return res;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> findByEmail(String email) {
        if (!hasText(email)) {
            throw new UserApiException(400, "email은 필수입니다.");
        }
        UserEntity user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UserApiException(404, "사용자를 찾을 수 없습니다."));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("ok", 1);
        res.put("item", Map.of(
                "_id", user.getId(),
                "email", user.getEmail(),
                "name", user.getName()
        ));
        return res;
    }

    private UserDtos.TokenDto issueTokens(UserEntity user) {
        String access = jwtTokenProvider.createAccessToken(user.getId(), user.getEmail(), user.getType());
        String refresh = jwtTokenProvider.createRefreshToken(user.getId());
        return new UserDtos.TokenDto(access, refresh);
    }

    private UserDtos.UserItem toItem(UserEntity u) {
        return new UserDtos.UserItem(
                u.getId(), u.getEmail(), u.getName(), u.getType(), null,
                u.getPhone(), u.getAddress(), u.getImage(),
                fromJson(u.getExtraJson()),
                formatTime(u.getCreatedAt()), formatTime(u.getUpdatedAt()),
                null, null
        );
    }

    private UserDtos.UserItem toItemWithAuth(UserEntity u, int notifications, UserDtos.TokenDto token) {
        return new UserDtos.UserItem(
                u.getId(), u.getEmail(), u.getName(), u.getType(), u.getLoginType(),
                u.getPhone(), u.getAddress(), u.getImage(),
                fromJson(u.getExtraJson()),
                formatTime(u.getCreatedAt()), formatTime(u.getUpdatedAt()),
                notifications, token
        );
    }

    private String formatTime(Instant instant) {
        if (instant == null) return null;
        return FMT.format(instant.atZone(KST));
    }

    private String toJson(Map<String, Object> map) {
        if (map == null || map.isEmpty()) return null;
        try {
            return objectMapper.writeValueAsString(map);
        } catch (JsonProcessingException e) {
            throw new UserApiException(400, "extra 필드 형식이 올바르지 않습니다.");
        }
    }

    private Map<String, Object> fromJson(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private Sort resolveSort(String sort) {
        if (!hasText(sort)) return Sort.by(Sort.Direction.DESC, "createdAt");
        String s = sort.trim();
        Sort.Direction direction = Sort.Direction.ASC;
        if (s.startsWith("-")) {
            direction = Sort.Direction.DESC;
            s = s.substring(1);
        } else if (s.startsWith("+")) {
            s = s.substring(1);
        }
        String property = switch (s) {
            case "_id", "id" -> "id";
            case "email" -> "email";
            case "name" -> "name";
            case "createdAt" -> "createdAt";
            case "updatedAt" -> "updatedAt";
            case "type" -> "type";
            default -> "createdAt";
        };
        return Sort.by(direction, property);
    }

    private boolean hasText(String v) {
        return v != null && !v.isBlank();
    }
}
