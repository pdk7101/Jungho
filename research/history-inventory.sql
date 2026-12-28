-- IEUM INVEST — 박정호 / AI assistance 이음
-- Existing D1 jungho-portfolio-sync. Read only.
-- Export result as JSON or CSV; do not expose credentials or portfolio_sync.
SELECT symbol, trade_date, open, high, low, close, volume
FROM kr_daily_history_v17
ORDER BY symbol, trade_date;
-- Raw OHLCV only: adjustment basis, source and availability timestamps
-- must be independently established before historical backtesting.
