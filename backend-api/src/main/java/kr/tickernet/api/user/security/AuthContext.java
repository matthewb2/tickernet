package kr.tickernet.api.user.security;

import io.jsonwebtoken.Claims;
import kr.tickernet.api.user.service.UserApiException;
import org.springframework.stereotype.Component;

@Component
public class AuthContext {

    private final JwtTokenProvider jwtTokenProvider;

    public AuthContext(JwtTokenProvider jwtTokenProvider) {
        this.jwtTokenProvider = jwtTokenProvider;
    }

    public Long requireUserId(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            throw new UserApiException(401, "로그인이 필요합니다.");
        }
        String token = authorizationHeader.substring("Bearer ".length()).trim();
        if (token.isEmpty()) {
            throw new UserApiException(401, "로그인이 필요합니다.");
        }
        try {
            Claims claims = jwtTokenProvider.parse(token);
            return Long.parseLong(claims.getSubject());
        } catch (UserApiException e) {
            throw e;
        } catch (Exception e) {
            throw new UserApiException(401, "로그인이 필요합니다.");
        }
    }
}
