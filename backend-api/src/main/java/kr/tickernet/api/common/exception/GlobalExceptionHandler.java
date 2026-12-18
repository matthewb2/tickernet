package kr.tickernet.api.common.exception;

import jakarta.validation.ConstraintViolationException;
import kr.tickernet.api.common.api.ApiResponse;
import kr.tickernet.api.common.api.ErrorResponse;
import kr.tickernet.api.user.service.UserApiException;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.List;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiResponse<Void>> handleBusiness(BusinessException e) {
        ErrorCode code = e.getErrorCode();
        return ResponseEntity.status(code.status())
                .body(ApiResponse.error(ErrorResponse.of(code.code(), e.getMessage())));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Void>> handleValidation(MethodArgumentNotValidException e) {
        List<ErrorResponse.FieldErrorDetail> details = e.getBindingResult().getFieldErrors().stream()
                .map(this::toDetail)
                .toList();
        ErrorCode code = ErrorCode.INVALID_REQUEST;
        return ResponseEntity.status(code.status())
                .body(ApiResponse.error(ErrorResponse.of(code.code(), code.message(), details)));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleConstraint(ConstraintViolationException e) {
        ErrorCode code = ErrorCode.INVALID_REQUEST;
        List<ErrorResponse.FieldErrorDetail> details = e.getConstraintViolations().stream()
                .map(v -> new ErrorResponse.FieldErrorDetail(v.getPropertyPath().toString(), v.getMessage()))
                .toList();
        return ResponseEntity.status(code.status())
                .body(ApiResponse.error(ErrorResponse.of(code.code(), code.message(), details)));
    }

    @ExceptionHandler(UserApiException.class)
    public ResponseEntity<ApiResponse<Void>> handleUserApi(UserApiException e) {
        String code = e.getStatus() == 401 ? "UNAUTHORIZED" : "USER_ERROR";
        return ResponseEntity.status(e.getStatus())
                .body(ApiResponse.error(ErrorResponse.of(code, e.getMessage())));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<ApiResponse<Void>> handleIllegalState(IllegalStateException e) {
        ErrorCode code = ErrorCode.INVALID_REQUEST;
        return ResponseEntity.status(code.status())
                .body(ApiResponse.error(ErrorResponse.of(code.code(), e.getMessage())));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleUnexpected(Exception e) {
        ErrorCode code = ErrorCode.INTERNAL_ERROR;
        return ResponseEntity.status(code.status())
                .body(ApiResponse.error(ErrorResponse.of(code.code(), code.message())));
    }

    private ErrorResponse.FieldErrorDetail toDetail(FieldError error) {
        return new ErrorResponse.FieldErrorDetail(error.getField(), error.getDefaultMessage());
    }
}
