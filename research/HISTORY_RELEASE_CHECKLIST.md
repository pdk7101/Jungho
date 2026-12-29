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

## 2026-12-29 KST — isolated automatic Analytics-to-storage advisory bridge
- New research/history-analytics-storage-bridge.mjs (a9efaba7) reuses existing sanitized Analytics diagnostic v2 and accountStoragePreflight. The bridge requires explicit read authorization, caller-provided transport (no default network access), independently sourced current UTC-day account-wide free quota and overhead evidence, and fresh storage evidence. It makes at most one read-only diagnostic request per invocation, no retry, checks day rollover and passes an unverified estimate only. The result is advisory, never storage authorization, and contains no token or account ID. No DB binding or writer in bridge.
- New scripts/verify-history-analytics-storage-bridge.mjs (443c861b) covers 14 synthetic cases including locked/missing transport, missing/free/stale quota, storage, HTTP 403/429, network failure, rollover, budget exhaustion, estimate tightening, integration through existing historySandboxOrchestrator -> meteredD1Storage using mocked DB, and sandbox lock. Targeted public standard Linux workflow commit 22b97acc, run 52475530814, job 162337217058 step 3 completed successfully. Existing verified CI suite not rerun. No real analytics, provider or D1 calls, no production writes/deployment, no secret values.
- This is an offline-tested integration boundary, not an operational quota adapter. Trusted input provenance, actual current subscription, account-wide usage (including Worker requests), storage and measured overhead still need independent live evidence; boolean flags are not proof. Owner dashboard screenshots remain historical observations only. Connector Billing/D1 rights previously denied; no renewed access attempt. Keep production lock; no real storage hook or schedule activated. Next: independently establish read-only account/worker evidence source, then authorize live diagnostic separately; no PDF regeneration yet.

## 2026-12-29 KST — combined account usage diagnostics and Worker baseline access
- Existing scripts/verify-worker-analytics.mjs confirms the research Worker expects CF_ANALYTICS_ACCOUNT_ID and CF_ANALYTICS_TOKEN, owner-authenticated GET and disabled-by-default diagnostic. This is source evidence only, not confirmation of deployed bindings or live token validity. Candidate v7 reference 4f9bc466 remains unverified as deployed.
- Actual Cloudflare Worker metadata list GET was refused HTTP 403 (empty list ambiguous; Workers Metadata Read-Only permission missing). No retry; no request to deployed Worker or secret values, no subscription/D1 GET repeats. Prior Billing Read/D1 permissions remain unresolved, so current Free-plan and deployed version/flag/secret presence were not verified. No live usage GraphQL call made.
- New research/history-account-usage-diagnostic.mjs (f6a2a950) reuses existing accountAnalytics parser, existing environment binding names, explicit injected transport and trusted fresh independent Free-plan evidence. Adds an account-wide Workers requests aggregate to the same single D1 GraphQL request, no per-script filter, no retry. Both adaptive estimates remain unverified, fail closed on missing/invalid metrics, auth/rate-limit response, stale/rollover or absent approval; no database, billing or deployment access. Official docs: https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/ and https://developers.cloudflare.com/analytics/graphql-api/sampling/ . Combined query schema and returned account coverage have not been verified against live API; Analytics may be sampled and is not authoritative quota. No claim of verified free remaining capacity or real authorization.
- scripts/verify-history-account-usage-diagnostic.mjs (8897db9f) passes 12 new mock-only cases. Dedicated standard public Linux CI 3b98b875, run 52476458672, job 162340282032 step 3 completed successfully. No prior suite rerun. No new secret, D1 or data provider calls, paid changes, deployment, production writes or PDF update.
- Next operational gate: obtain minimal read-only Workers Metadata Read, Billing Read and Account Analytics Read permissions (or owner-provided evidence); actual token binding name and version/flag only, not values. Confirm independent quota source and storage/overhead evidence before any live diagnostic or storage authorization. Do not rerun confirmed tests absent relevant changes.

## 2026-12-29 KST — independent KR 252-session evidence review
- Owner console navigation did not establish active c41fad55 deployed source: editor continued to display 50227560 latest. Earlier [owner baseline](HISTORY_WORKER_OWNER_BASELINE_20261229.md), [Free plan](HISTORY_WORKER_FREE_PLAN_EVIDENCE_20261229.md) and [source access](HISTORY_WORKER_SOURCE_ACCESS_20261229.md) records preserved. Stop repeated dashboard navigation; no deployment or diagnostic flag activation.
- Added research/history-kr-evidence-review.mjs (fe2a8b91), composing existing raw byte hash verification, provider rights registry, exact coverage assessment, adjustment evidence gate and point-in-time validation. Rejects unreviewed source/rights, corrupt bytes, mixed symbol, missing or extra sessions, mismatched adjustment basis or close, and future price/vintage. Requires exactly 252 verified eligible sessions, independent calendar/listing/manifest/rights provenance and explicit timing evidence. Returns review status only, never backtest/collection/storage authorization. Expected hash and evidence flags still require independent trusted source; source rights, listing/calendar and historical publication timestamps are not established by this implementation. KR-only; not a US adapter.
- Targeted synthetic test file 5e25024f, workflow 1f804911, run 52480712635 job 162354296046 step 3 successful: 13 checks, no previous CI suite rerun. Synthetic rows are not actual market prices or rights. No actual provider, Analytics or SQL requests, no production modifications/deployment/PDF update.
- Actual FSC 003280 251/252 remains incomplete; KRX reference for 20261224 must not be merged without verified rights, source consistency, raw archive and adjustment evidence. ETF 252-session dataset remains missing. No real backtest authorized. Release lock retained.
