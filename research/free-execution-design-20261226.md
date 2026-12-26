# IEUM INVEST — GA-07 free execution architecture
Owner: 박정호 (Park Jungho). AI assistant: 이음.
Depends on GA-02/03/06 and existing verified collection. Draft only.

## Execution order
Reuse existing collector and confirmed completed-session trigger. No new cron or polling. Validate identity, calendar, freshness, price basis and provider rights. Deduplicate by provider/instrument/session/basis; use revision hash to invalidate derived results. Reuse licensed common bars and metrics; keep account data private. Calculate only changed instruments and requested horizons. Commit complete validated batches atomically; failed or partial batches never overwrite last confirmed records. Display last confirmed session and unavailable current signal when stale. Browser-local calculation where appropriate; no paid AI.

## Quota and retention
For each provider independently, available request budget=max(0, verified limit-used-reserved-inflight-safety margin). Unknown limit/usage/rights => no new optional network work. Existing essential collection prioritized over discovery; bounded retries counted. Concurrent reservations must be atomic before requests; uncertain requests counted until reconciled. Storage gate uses verified bytes/rows limit, existing usage, reserved capacity and projected batch. Retain required indicator warmup, audit evidence and user records. Only evict licensed reproducible cache after explicit retention policy; never silently delete holdings or transaction history. If insufficient space, defer optional work and notify. No automatic paid upgrade. No claim of measured capacity.

## Acceptance plan (not executed)
Duplicate session, corrected bar, partial batch, stale data, unknown quota, zero budget, concurrent reservations, retry exhaustion, storage pressure, protected records, user isolation, no paid calls, existing collector parity. No production, DB, schedule, credentials or order changes. PDF integration pending.
