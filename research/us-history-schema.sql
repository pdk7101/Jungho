-- Research migration proposal only. Do not execute on production before approval.
CREATE TABLE IF NOT EXISTS research_us_history_v17 (
 symbol TEXT NOT NULL CHECK(length(symbol) BETWEEN 1 AND 15),
 trade_date TEXT NOT NULL CHECK(length(trade_date)=8 AND trade_date NOT GLOB '*[^0-9]*'),
 adjustment_revision TEXT NOT NULL CHECK(length(adjustment_revision) BETWEEN 1 AND 128),
 basis TEXT NOT NULL CHECK(basis='split-adjusted'),
 source TEXT NOT NULL CHECK(source='Alpaca SIP split daily'),
 open REAL NOT NULL CHECK(open>0),
 high REAL NOT NULL CHECK(high>0),
 low REAL NOT NULL CHECK(low>0),
 close REAL NOT NULL CHECK(close>0),
 volume INTEGER NOT NULL CHECK(typeof(volume)='integer' AND volume>=0),
 recorded_at TEXT NOT NULL,
 CHECK(low<=open AND low<=close AND high>=open AND high>=close),
 PRIMARY KEY(symbol,adjustment_revision,trade_date)
) WITHOUT ROWID;
-- Only an independently reviewed revision may be selected for analysis.
CREATE TABLE IF NOT EXISTS research_us_history_revision_v17 (
 symbol TEXT PRIMARY KEY,
 adjustment_revision TEXT NOT NULL,
 evidence_ref TEXT NOT NULL CHECK(length(evidence_ref)>0),
 verified_at TEXT NOT NULL
) WITHOUT ROWID;
-- No triggers, scheduled jobs, DELETE, or changes to existing tables.
-- A future writer must compare overlapping rows before inserting and commit atomically.
-- Actual calendar validity, revision provenance and free-tier capacity are upstream gates.
