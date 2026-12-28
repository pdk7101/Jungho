# IEUM INVEST — history release gate (2026-12-29 KST)
Owner: 박정호. AI assistance: 이음.
Research branch only; existing production untouched.

Verified CI:
- Collector supplementary fields: 52326701307
- Atomic SQLite insert: 52327806427
- Budget planning: 52328183572
- Concurrent reservation: 52328731254
- Guard integration: 52329161221
- Operational release lock: 52329552715

Release blockers:
- Confirm actual D1 schema and free-tier quota evidence with owner.
- Confirm provider entitlement, historical sessions, listing dates, corporate actions and point-in-time adjustment evidence.
- Connect actual quota evidence and atomic reservation to worker; include reservation overhead, concurrent existing workloads, storage limits and reset windows.
- Historical repair ingestion remains incomplete; latest dynamic collector alone cannot fill historical gaps.
- Run actual historical backtest only after provenance and coverage gates pass.
- Owner approval before production migration/deployment. No automatic orders.
- Keep supplementary write path disconnected until all relevant gates pass.
- PDF updates suspended at owner request.

Next operational step: read-only D1 inspection, no schema changes or credentials requested:
```sql
SELECT name FROM sqlite_master WHERE type='table' AND name IN ('kr_daily_history_v17','kr_history_supplement_v17','kr_supplement_reservation_v17');
```
Previously exported 600 bars do not establish adjusted history or full coverage.
