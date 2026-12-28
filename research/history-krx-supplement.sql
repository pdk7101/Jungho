-- IEUM INVEST / 박정호. Candidate migration only; do not execute without approval.
CREATE TABLE IF NOT EXISTS kr_history_supplement_v17 (
 symbol TEXT NOT NULL,
 trade_date TEXT NOT NULL CHECK(length(trade_date)=8 AND trade_date NOT GLOB '*[^0-9]*'),
 close REAL NOT NULL CHECK(close>0),
 change_price REAL NOT NULL,
 change_rate REAL NOT NULL,
 listed_shares INTEGER NOT NULL CHECK(typeof(listed_shares)='integer' AND listed_shares>0),
 source TEXT NOT NULL CHECK(source IN ('KRX-ETF','KOSPI','KOSDAQ')),
 observed_at TEXT NOT NULL,
 PRIMARY KEY(symbol,trade_date)
);
