CREATE TABLE IF NOT EXISTS holder_returns (
    id BIGSERIAL PRIMARY KEY,
    symbol VARCHAR(20) NOT NULL,
    return_rate NUMERIC(10, 2) NOT NULL,
    nickname VARCHAR(50),
    user_id BIGINT,
    stage VARCHAR(20) NOT NULL DEFAULT 'STAGE1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_holder_returns_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_holder_returns_symbol ON holder_returns (symbol);
CREATE INDEX IF NOT EXISTS idx_holder_returns_symbol_created_at ON holder_returns (symbol, created_at DESC);
