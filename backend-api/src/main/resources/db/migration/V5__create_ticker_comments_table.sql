CREATE TABLE IF NOT EXISTS ticker_comments (
    id BIGSERIAL PRIMARY KEY,
    symbol VARCHAR(32) NOT NULL,
    market VARCHAR(16) NOT NULL,
    user_id BIGINT,
    parent_id BIGINT,
    author_name VARCHAR(60) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'USER',
    return_rate DOUBLE PRECISION,
    content VARCHAR(2000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ticker_comments_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_ticker_comments_parent FOREIGN KEY (parent_id) REFERENCES ticker_comments(id)
);

CREATE INDEX IF NOT EXISTS idx_ticker_comments_symbol_created
    ON ticker_comments (symbol, market, created_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_ticker_comments_parent
    ON ticker_comments (parent_id);
