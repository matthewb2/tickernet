package kr.tickernet.api.common.api;

import java.time.OffsetDateTime;
import java.util.List;

public record ErrorResponse(
        String code,
        String message,
        List<FieldErrorDetail> details,
        OffsetDateTime timestamp
) {
    public static ErrorResponse of(String code, String message) {
        return new ErrorResponse(code, message, List.of(), OffsetDateTime.now());
    }

    public static ErrorResponse of(String code, String message, List<FieldErrorDetail> details) {
        return new ErrorResponse(code, message, details, OffsetDateTime.now());
    }

    public record FieldErrorDetail(String field, String reason) {
    }
}
