# IEUM INVEST — encrypted paging acceptance gate
Owner: 박정호 / AI assistance: 이음. 2026-12-31 KST. Design only; no implementation or new measurements. Recovery baseline c4010f97920f3e195f85723eea2e1d06f7995b97 and verified implementation 4387e8a18e0b6ca6b89f0a2b0f496238f8ed4a2f remain unchanged.

## New acceptance criteria
- Ordinary unfiltered list: preserve exact existing ordering (createdAt descending, id localeCompare tie-break), total, 20-item page and empty out-of-range behavior. Compare first, middle and final pages on synthetic 10/50/100/1000-summary fixtures; 1000 is a logical limit, not a claim that bodies fit the byte cap.
- Proposed target at 100 notes: at most 22 logical returned rows for an ordinary page (ledger + directory + up to 20 entries, or fewer packed rows); compare against recorded 101 rows and 32212 ciphertext bytes. Count actual SQL statements, returned rows, bytes, changed rows and CPU; report physical file overhead separately. No claim about D1 billed rows.
- Preserve category, trash and body-search semantics; bounded scan fallback for search is acceptable if explicit and measured separately. No plaintext title, category, date, instrument or body index. No new leakage without explicit review.
- New index must be authenticated, owner-bound, versioned and atomically consistent with head/ledger writes; stale, missing, swapped, truncated or tampered index must fail closed. Include interrupted update, concurrent stale writer, page boundary insert, edit, trash/restore and confirmed purge cases. No silent repair or production migration.
- Measure write amplification and total storage, not just list savings. Proposed stop rule: end optimization if ordinary page meets row target, ciphertext read decreases, and added write/storage cost is documented and acceptable against existing free-budget policy. If tradeoffs are adverse, retain verified baseline; do not optimize indefinitely. Actual provider billing remains unverified.

## Resume
Implement isolated candidate and scoped CI only after security design review. Do not repeat baseline suites or measurements without relevant changes. No real market API, credentials, paid resources, deployment or PDF refresh. This document is a new acceptance gate, not evidence of implementation or completion.
