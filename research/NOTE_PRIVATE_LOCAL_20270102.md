# IEUM INVEST — encrypted local journal candidate
박정호 / AI 보조 이음 — 2027-01-02 KST.
- Parent: private investment journal release. Recovery: 8a0fdcbcea7640d4d2cc655599c10c02c40822a8. Production and cloud staging locks remain unchanged.
- Reuse existing incremental WebCrypto codec, encrypted head/revision layout, controller, validation and trash behavior. New independent IndexedDB binding: PBKDF2-SHA256 600000 derives a transient 256-bit key once per session; new random salt; encrypted head/revision/ledger only; atomic optimistic generation checks; no plaintext fallback, auto provisioning, reset or network. invest-note-view replaces Node-only deep comparison with exact primitive flat-note comparison for native browser import.
- Synthetic only; no real user data, no new cloud resources/API, no production integration. Browser data can be cleared by browser/user; not adequate as sole durable backup. Same-origin scripts while unlocked remain a trust boundary; lock prevents future requests, not an already committing transaction. No cross-device sync, UI/backup/restore/real-device acceptance yet. Do not present as production-ready or substitute for cloud synchronization without explicit agreement.
- New browser test covers explicit provision, password rejection, persistence over Chrome restart, encrypted row inspection, concurrent stale edit handling, unlock without rewrites, confirmed purge and lock. Local Chromium launcher missing its executable; local browser test did not run. GitHub CI requested for new scope, result pending.

## Browser recovery checkpoint
Recovery 334d0cb9bbec8b1f05a29b287a1044b08acc1f51; browser CI 53157313747 and analytics CI 53157313608 successful. Preserve this baseline. Existing note-local-backup-crypto.mjs is reusable for authenticated backup envelopes; encrypted vault export/restore adapter remains unimplemented. Restore must validate all ledger/head/revision links before atomic insertion into an empty vault, never overwrite existing records. Production locked.

## Encrypted export recovery
Recovery d63e6d4f8bab79f5cf6cb5525ec756a0a5e5da11; browser CI 53157641729 successful. Existing backup codec wraps an atomic encrypted row snapshot; export remains synthetic and requires unlocked session. Restore requires original vault password as well as backup password if different. No restore or download UI yet. Preserve existing data and reject overwrite. Analytics CI was still running at observation. Production locked.

## Atomic restore recovery
Recovery 5775e0a8abe708deae7ea259982ef6ad1561cee6; browser CI 53157863959 and analytics CI 53157864015 successful. Restore authenticates both passwords, checks ledger and history links, rejects nonempty destination and inserts atomically. Synthetic browser test only; no actual user data or production authorization. Close local backup/restore implementation scope; next integrate existing journal UI with private vault, explicit unlock/create/backup/restore controls. No repeat tests absent relevant changes.

## Encrypted journal UI recovery
Recovery dbef45938e4b3b04f8892bfc18e496c022f72ef1; browser CI 53158501914 and analytics CI 53158501917 successful. Existing preview reused in storage=encrypted mode. Unlock/save, 390/1100 widths, generated download blob, password clearing, relock and overwrite rejection verified. Actual filesystem download and successful empty-vault restore through UI remain unverified; underlying restore tested separately. No production or cross-device sync authorization. Preserve recovery and proceed to targeted UI acceptance and integration packaging.

## V17 integration recovery
Empty-vault UI restoration CI 53158710449 passed at 51a592a. V17 encrypted entry and return navigation integrated in isolated candidate; recovery 919e7201f58b52b1303846cd400ce051c8d6290d, navigation CI 53159057747 and analytics CI 53159057827 passed. Synthetic browser acceptance only. Production main and deployment remain locked. Actual device download, real-data authorization, legacy record migration policy and automatic cross-device synchronization remain open. Local-only candidate must not be represented as completed cloud sync. No repeated acceptance absent relevant changes.

## Cross-device integration boundary
Reuse existing note-owner-browser-session.mjs and cloud controller; current browser session is explicitly loopback-only with injected fetch and fixed research endpoint. Do not point it at production or silently upload local encrypted rows. Local password vault and server owner vault have different keys and revision domains. Keep local candidate independent; cloud mode requires authorized owner session, provider quota inclusion contract (see NOTE_CLOUD_QUOTA_20270101.md), and explicit import/conflict policy before real records. No automatic fallback from cloud to local writes. Existing successful UI recovery remains unchanged.

## Three-way conflict comparison recovery
Synthetic classifier ff5b2c5, tests df73395, CI recovery 4ed91c4bfb3b16ffc445667ea9d2ed3f2b29b145. CI 53159580238 and analytics 53159579997 passed. Comparison only; missing copies and missing bases require review, deletion is blocked, no write authority. No production deployment or live synchronization. Next integration must preserve complete note fields and lifecycle semantics; no automatic deletion or implicit migration.

## Lifecycle comparison recovery
74866bf implementation, 930b8ad4ecea49ba54f5a6740ee6027229edf036 recovery; CI 53159886646, analytics 53159886569, historical 53159886576 passed. Advisory comparison only; trash/restore divergence requires review and purge is blocked. No automatic transitions, transport or production authorization. Preserve verified scope without repeat testing absent changes.

## Delta selection recovery
6d62766 planner, 98a1aa8 tests, f9faf5ce01b3afc9558a5be787e27430cc00791f recovery. CI 53160394823 and analytics 53160394768 passed. Synthetic 100-record test: 97 unchanged, 2 upload candidates, 1 download candidate; 97% reduction in selected record count only, not measured provider usage. Missing copies, lifecycle divergence and conflicts require review. Limit 1000 entries is provisional. No transport, write authority or production deployment.

## Save request planning recovery
Independent note/lifecycle revision correction 5bfb298, test ba852ab, CI 53160738285 passed. Save planner 549eda3, tests 9477fed, recovery 003814c619e83424d29e8b0749168a926e15588d; CI 53160925703 and analytics 53160925700 passed. Destination revisions used for optimistic save requests. Synthetic planning only, no transport or write authority. Actual controller integration, new-record policy, durable common base and quota reconciliation remain open.

## Encrypted controller delta integration
Recovery 5698235cd05a4ff136c917c3bf1b7525d35c4aef. CI 53161096596, staging package 53161096601, analytics 53161096718 and historical 53161096573 passed. Synthetic SQLite controller saved selected change, read revision 2, rejected replay and retained ciphertext. Test-only direct invocation, not network transport or authorized production writes. Durable common base, new records, quota inclusion and actual devices remain unresolved.

## New-record review recovery
Planner ab2f55a, tests and recovery 1a21c2dcb19745c74a130a4056d980023f33a807. CI 53161304197, analytics 53161304200 and historical 53161304181 passed. First-revision active candidates require review; missing/deleted copies cannot generate automatic save requests. No proof of actual newness, no creation authorization, no transport. Durable common base and explicit creation policy remain open.

## Common base candidate recovery
Module ab246ac, tests 76dc775, recovery 902ba628cc38dc0f7d7abe6a321093383b544c7e. CI 53161608075 and analytics 53161608209 passed. Matching synthetic active detail readbacks yield a candidate with independent note/lifecycle revisions. No durable storage, authenticated readback provenance, transport or write authorization. Candidate contains note plaintext in memory only; encrypted persistence and planner adaptation remain open.

## Common base encryption recovery
Module 0275afd, tests 7c03bf6, recovery 83790aa737dc7a652d11e19b4e3cbae4ca334245. CI 53161832236 and analytics 53161832218 passed. Existing AES-GCM codec reused with isolated scope, locator and generation binding; wrong key/scope/id/generation and tampered ciphertext rejected. Synthetic envelope only; no durable persistence, trusted generation watermark or rollback prevention. No production authorization.

## Common base browser persistence recovery
Store 02dfc6a, browser tests d2de79d, recovery c4f52a32febeb39c816f0d13beaf275048ba007c. CI 53162178580 and analytics 53162178475 passed. Synthetic IndexedDB concurrent compare-and-save, stale rejection, generation increment and browser process restart verified. No full database rollback protection, trusted external generation, production key integration or actual device transport. Do not claim production readiness.

## Explicit new record request recovery
Planner 4764854, tests 144d315, recovery 6799ae7c410dd00bc21bb619f7ee255477877afd. CI 53162469614 and analytics 53162469561 passed. Explicit matching confirmation yields synthetic create-only request expectedRevision 0. No actual destination write, trusted confirmation UI or transport authorization. Destination controller integration remains pending.

## Confirmed new record controller integration recovery
Recovery 6fa5bb0f841c71c531354dee1069b983c62f9385. CI 53162644575, 53162644622, 53162644593, 53162644701 all passed. Synthetic direct controller invocation verifies create-only request, independent controller readback, duplicate/trash/purge rejection, ciphertext and generation stability. No actual network transport or production authorization. Shared authoritative vault should be evaluated before adding further replication features; quota inclusion blocker remains unresolved.
