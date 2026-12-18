package kr.tickernet.api.user.controller;

import kr.tickernet.api.user.service.UserApiException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = UserController.class)
public class UserApiExceptionHandler {

    @ExceptionHandler(UserApiException.class)
    public ResponseEntity<Map<String, Object>> handleUserApi(UserApiException e) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", e.getOk());
        body.put("message", e.getMessage());
        return ResponseEntity.status(e.getStatus()).body(body);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException e) {
        String message = e.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .filter(m -> m != null && !m.isBlank())
                .collect(Collectors.joining(", "));
        if (message.isBlank()) message = "요청 값이 올바르지 않습니다.";
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", 0);
        body.put("message", message);
        return ResponseEntity.badRequest().body(body);
    }
}
