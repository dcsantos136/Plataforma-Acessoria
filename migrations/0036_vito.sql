CREATE TABLE vito_calls (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, fingerprint TEXT NOT NULL,
 day TEXT NOT NULL, started INTEGER NOT NULL, blocked_until INTEGER DEFAULT 0
);
CREATE INDEX vito_time ON vito_calls(started);
CREATE INDEX vito_day ON vito_calls(day);
