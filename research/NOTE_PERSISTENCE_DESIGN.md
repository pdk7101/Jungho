# IEUM INVEST — 투자 일지 영구 저장 설계 검토
박정호 / AI 보조 이음. 2026-12-31 KST. Research only.
## Constraints
SERVICE_MODE=0; no paid resources, provider calls, production migration or secret exposure. Existing portfolio synchronization remains unchanged.
## Proposed architecture (not implemented)
Browser IndexedDB stores private notes and revision history locally, with transactional lifecycle changes and explicit encrypted backup. No remote write by default. Existing Node SQLite research modules are reference behavior, not browser or Worker runtime code. Remote synchronization requires separate authenticated owner-scoped protocol and explicit authorization; never reuse public read endpoints for private notes.
## Required acceptance
Persistence after reload/restart; atomic revision and lifecycle updates; stale revision rejection; no automatic purge; storage quota errors preserve existing records; encrypted export/restore compatibility; no plaintext in logs; browser origin isolation; backup recovery after local storage eviction; real device checks.
## Open decisions
Local-only persistence cannot provide automatic cross-device sync. Evaluate existing authenticated D1 route separately, including ownership, quota accounting and conflict semantics. No new D1 table or deployment authorized. Browser crypto compatibility and bounded memory must be validated before release. IndexedDB is not a guarantee against browser eviction or device loss.
