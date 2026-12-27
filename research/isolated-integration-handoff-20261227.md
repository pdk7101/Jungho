# IEUM INVEST — 2026-12-27 integration checkpoint
Owner: 박정호 / AI assistant: 이음

- Candidate before this record: dd03789600055b2830ab50abf8f9d60cd20de308
- Isolated review branch: review/sync-consent-isolated-20261227
- 53 added research/test files; 21 configured offline test commands (prior integration tally, not a fresh tree audit).
- Collection, technical and horizon preview composition implemented; explicit synthetic-only gate.
- New integration tests have NOT been executed. No production deployment or actual device acceptance.
- Manual workflow exists only on review branch; dispatch availability and billing allowance unconfirmed.
- Next: execute offline tests against exact candidate, fix failures, add positive-path integration coverage, connect isolated preview screen, verify browser/device, then review deployment separately.
- Preserve production data, secrets, sync configuration and existing UI. No paid resources or production changes.
- Cumulative PDFs pending completion and verification of development unit.

## 2026-12-27 KST — execution and preview release candidate
- Exact isolated base 7f82ba839b494d503f5e86062ece0472747763ed: 55 changed paths materialized (including workflow + handoff), with two existing dependencies from same commit. All 21 configured Node v24.24.0 offline scripts passed. The workflow itself was not dispatched.
- Three subsequent source/test edits through e9891239b770b08be4b945370860d12961911dbb: unavailable evidence displays neutral '판단 불가 · 자료 미확인', separate from WAIT; full synthetic enabled render, policy independence, deduplication and cleanup tested. Three affected scripts passed; Git blob hashes matched local tested bytes. No live data or real decisions.
- Existing architecture-v17 preview base b4c265d95766cafd2b5db9ecb0904fc6dd3a530b: exact 63 build input files materialized, approved icon/asset list, schedule guards, dependency closure and local build passed. Existing collection/registry/calendar dependency files match isolated candidate where compared. No branch-wide merge.
- Reused existing development investment contract test (379 assertions passed); all eight remaining V16 regression scripts passed locally. Existing sync race suite passed; synthetic consent tests also passed including same-credential opt-in, mismatch rejection and storage-failure rollback. Existing immutable PR27 baseline CI failure is independent, still open. Preview branch fast-forward test-only commit 424b318632a1572f2c38fc36e077a3975b20cbb2; runtime assets unchanged. Actual Cloudflare build/deployment unconfirmed: connector permission renewal requested; observed live preview shows approved logo and read-only notice, JEPQ absent unauthenticated, script version zeros. No real credentials entered, no owner device acceptance. No main/Worker/DB/schedule/order/cost changes. Research components remain synthetic-only; no deployment claim for them. Cumulative PDFs pending fully verified unit.
