CREATE TABLE IF NOT EXISTS recent_views (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    symbol VARCHAR(20) NOT NULL,
    market VARCHAR(20),
    name VARCHAR(100),
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_recent_views_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT uk_recent_views_user_symbol UNIQUE (user_id, symbol)
);

CREATE INDEX IF NOT EXISTS idx_recent_views_user_viewed_at ON recent_views (user_id, viewed_at DESC);
