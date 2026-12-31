# V17 modular core — 2026-12-31
Owner: 박정호. Baseline release candidate f646137; production unchanged.
First isolated read facade reuses existing totals, account summary and dividend interfaces. No credential accessor, storage migration, network, DOM or refresh calls. Missing methods and exceptions are distinct from zero. Synchronous interfaces only; existing implementations are not rewritten. Synthetic tests cover adapter behavior, not real account correctness. Not wired into dashboard; no production deployment. Journal release remains gated. Further dependency review must verify underlying getters' side effects before integration. No paid resources, market API calls or PDF update.

## Side-effect audit
Baseline account-summary.js lines 253–309: getDisplayTotals calls referenceDisplay, which can persist a valuation reference through saveReference. Exclude it from the read facade; use getTotals instead. This intentionally returns raw calculated totals, not the display's locked reference value. Existing display path remains unchanged. Transitive dependencies still require audit before wiring. portfolio-totals.js totals and kr-dividends.js accountTotal are calculation entry points, not proof of transitive purity.

## Independent query results
Reviewed account-summary tossComputed, kiwoomComputed, tossOfficial, usPayout and domestic ledger helpers. Account totals depend on portfolio totals, KR app and broker snapshot; dividend totals depend on US KRW and domestic ledger. Added optional snapshot aggregator preserving each status and original completeness metadata; it is not an atomic market snapshot and may duplicate existing calculation calls. No dashboard wiring until transitive side effects and performance are reviewed. Parameterized domestic account query excluded from aggregation.

## Scoped calculation reuse
Added opt-in account getter accepting a portfolio reader; existing getTotals retains prior behavior. Facade snapshot supplies one result per invocation, never a cross-refresh cache. Synthetic adapter test checks reuse and freshness; real legacy integration and transitive side effects still require verification. Research branch only.

## Legacy integration gate
VM test loads actual account-summary.js with readonly mount disabled and synthetic cached broker data. Compares legacy and facade results and counts portfolio calls; blocks writes, timers and fetch in fixture. Not a real browser or full transitive dependency test.

## First dashboard connection (research only)
Removed unused getDividends invocation from receipt update; render uses facade for legacy payout query. Existing confirmedPayouts fallback retained; error becomes unavailable input. Build manifests and browser integration remain pending; do not deploy this branch.

## Packaging gate
Added facade to normal Pages and isolated bundle manifests. Journal-only overlay explicitly refuses modular dashboard because account-summary.js also changed; separate release required. CI builds synthetic preview locally without deploying or calling providers. Existing schedules unchanged.

## Payout integration gate
Packaging CI 52878886263 passed. Added synthetic storage tests against actual payout reconciliation and facade: confirmed amounts including zero, failed getter and mismatched sync base. No actual account data or browser mount; production remains locked.

## Packaged module execution gate
Payout CI 52879025981 passed. Added import test against generated preview files, not source tree, to resolve transitive ES module imports and verify manifest entries. Fetch blocked during import. No DOM mount or browser acceptance implied. Existing browser runner not present at attempted research/note-browser-check.mjs path on this branch; browser gate remains pending.

## Browser smoke gate
Packaged import CI 52879219031 passed. Added loopback-only Chromium smoke for readonly preview at 1280 and 390 px, blocking external requests and checking logo, module import and page errors. Uses existing GitHub runner, no paid service requested. Not full dashboard or real account acceptance. CI pending.
