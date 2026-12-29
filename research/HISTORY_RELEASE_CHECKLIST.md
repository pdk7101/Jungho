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

## 2026-12-29 KST — read-only connector follow-up
- Existing owner-console evidence: [post-migration verification](history-d1-post-migration-20261229.md) confirms all three target table names and counts 600 / 0 / 0 at that inspection; this is historical screenshot evidence, not a new independent SQL result.
- Existing [account quota snapshot](history-d1-account-quota-20261229.md): Dec 28 historical rounded totals 48.86k/5M rows read, 182/100k rows written, 249.86 kB/5 GB storage and 3/10 DBs. [Per-DB screenshot](history-d1-usage-audit-20261229.md) is not account-wide quota.
- Actual Cloudflare connector attempt: subscription list GET returned HTTP 403 (missing Billing Read); D1 database list GET returned HTTP 401 (missing D1 Metadata Read or D1 Read). Existing dashboard tabs showed login wall. No credential values requested, no permission changes, no retries, no SQL sent and no database or provider data modified.
- Official current pricing: https://developers.cloudflare.com/d1/platform/pricing/ ; free daily 5M read rows and 100k written rows. https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/ confirms Free-plan queries fail at daily caps and reset midnight UTC (09:00 KST). These general limits do not establish the account's current subscription or remaining capacity.
- Status: historical table existence evidenced; fresh live schema and account-wide current-day quota NOT independently verified. Retain production release lock. Next authorized inspection requires existing dashboard access or minimal read-only Billing Read and D1 Read plus Account Analytics Read for current usage; confirm actual Free plan first, then run at most one checklist metadata SELECT. No paid plan changes, provider calls, migration, deployment, or PDF regeneration. Only this research checklist is amended; existing verified CI is not rerun.

## 2026-12-29 KST — owner dashboard daily usage follow-up
Owner-provided D1 overview screenshot, December 29–29: 3/10 databases, 15.96k/5M read rows, 24/100k written rows, 266.24 kB/5 GB storage. Approximate remaining reads 4,984,040; writes 99,976 at screenshot time. jungho-v17 shows 7.84k reads/0 writes; jungho-portfolio-sync 8.11k reads/24 writes; jungho-kr-candidate zero. Rounded dashboard snapshot supports free-tier-sized limits and substantial headroom at capture, not live machine-verifiable quota or independent subscription confirmation. No SQL, permission changes, production changes or provider calls. Existing release lock remains; no repeat of successful CI. Next: read-only metadata verification when access permits.

## 2026-12-29 KST — owner console metadata verification
Owner supplied actual D1 console SELECT result for jungho-portfolio-sync: all three checklist tables returned (kr_daily_history_v17, kr_history_supplement_v17, kr_supplement_reservation_v17), query time 0.82 ms, response 688 ms. Overview showed 8 tables and 135 kB storage. Table existence gate passed via owner console; no independent connector access or row-level verification claimed. Daily dashboard evidence recorded previously; automated fresh quota evidence remains pending. No migration, additional SQL, provider calls or deployment by assistant. Keep release lock; next integrate verified quota evidence and reservation guard offline, without enabling writes. Do not repeat metadata check absent schema changes.
