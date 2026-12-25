-- Review-only SQL. Run separately on the existing KR and US databases.
-- No schema changes, writes, deletes, or external provider requests.
-- KR: actual stored date inventory (not the 60-row API response).
SELECT symbol, COUNT(*) AS stored_rows, MIN(trade_date) AS oldest_date,
 MAX(trade_date) AS newest_date
FROM kr_daily_history_v17 GROUP BY symbol ORDER BY symbol;
-- US: latest stored payload inventory. Invalid JSON must not be parsed.
SELECT symbol, expected,
 CASE WHEN json_valid(payload) THEN json_array_length(payload,'$.bars') ELSE NULL END AS stored_bars
FROM us_daily_v17 ORDER BY symbol;
-- Counts alone do not establish continuity, source validity or adjusted-price basis.
