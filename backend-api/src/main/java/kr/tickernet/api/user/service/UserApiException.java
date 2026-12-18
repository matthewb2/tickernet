package kr.tickernet.api.user.service;

public class UserApiException extends RuntimeException {
    private final int status;
    private final int ok;

    public UserApiException(int status, String message) {
        super(message);
        this.status = status;
        this.ok = 0;
    }

    public int getStatus() {
        return status;
    }

    public int getOk() {
        return ok;
    }
}
