-- IEUM INVEST — 박정호 / AI assistance 이음. Research migration only.
CREATE TABLE IF NOT EXISTS kr_history_attempt_budget_v17 (
 window_id TEXT PRIMARY KEY,
 max_attempts INTEGER NOT NULL CHECK(typeof(max_attempts)='integer' AND max_attempts>0),
 min_interval_ms INTEGER NOT NULL CHECK(typeof(min_interval_ms)='integer' AND min_interval_ms>0),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(typeof(attempts)='integer' AND attempts>=0 AND attempts<=max_attempts),
 last_attempt_at INTEGER,
 CHECK((attempts=0 AND last_attempt_at IS NULL) OR (attempts>0 AND typeof(last_attempt_at)='integer' AND last_attempt_at>=0))
);
