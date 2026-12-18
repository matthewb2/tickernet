package kr.tickernet.api.user.controller;

import jakarta.validation.Valid;
import kr.tickernet.api.user.dto.UserDtos;
import kr.tickernet.api.user.service.UserService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public UserDtos.UserListResponse list(
            @RequestParam(name = "_id", required = false) Long id,
            @RequestParam(required = false) String email,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String phone,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String address,
            @RequestParam(required = false) String custom,
            @RequestParam(required = false, defaultValue = "1") int page,
            @RequestParam(required = false, defaultValue = "10") int limit,
            @RequestParam(required = false) String sort
    ) {
        return userService.list(id, email, name, phone, type, address, custom, page, limit, sort);
    }

    @PostMapping
    public UserDtos.UserSingleResponse create(@Valid @RequestBody UserDtos.CreateUserRequest request) {
        return userService.create(request);
    }

    @PostMapping("/signup/oauth")
    public UserDtos.UserSingleResponse signupOauth(@Valid @RequestBody UserDtos.OAuthSignupRequest request) {
        return userService.signupOauth(request);
    }

    @PostMapping("/login")
    public UserDtos.UserSingleResponse login(
            @Valid @RequestBody UserDtos.LoginRequest request,
            @RequestParam(required = false, defaultValue = "1d") String expiresIn
    ) {
        return userService.login(request, expiresIn);
    }

    @PostMapping("/login/with")
    public Map<String, Object> loginWith(@Valid @RequestBody UserDtos.LoginWithRequest request) {
        return userService.loginWith(request);
    }

    @PostMapping("/login/google")
    public UserDtos.UserSingleResponse loginWithGoogle(@Valid @RequestBody UserDtos.GoogleLoginRequest request) {
        return userService.loginWithGoogle(request);
    }

    @GetMapping("/name")
    public Map<String, Object> findByName(
            @RequestParam String name,
            @RequestParam(required = false) String email
    ) {
        return userService.findByName(name, email);
    }

    @GetMapping("/email")
    public Map<String, Object> findByEmail(@RequestParam String email) {
        return userService.findByEmail(email);
    }
}
