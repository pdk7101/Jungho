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
