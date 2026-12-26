# Analysis integration baseline — 2026-12-26

Research only. No runtime imports or production changes.

## Existing paths
- US legacy: us-signals.js evaluate/decision; SCHD/SPYM share low-price and trend logic; AGNC adds mortgage REIT review; CONY pause overrides technical signals. Preserve KRW cap, session checks, quantity, average cost, review-only sell and user settings.
- US new: dashboard-unified-v17.mjs jepqSavedDirection / newUSCardRows; exact-date cached split-adjusted 40-bar audit, confirmed positions, JEPQ price rules. Other new US instruments currently wait without a strategy.
- SPCX: separate extraQuotes and reference-only price band.
- KR legacy: index.html nextSessionPlan / verdict / cardDecision; preserve prior-session reference distinction.
- KR unified: dashboardKRPlan -> krUnifiedClosePlan, buildKRCardSignals, createKRCapEngine, evaluateKRClose; krDecision handles Toss recovery review and fallback wait for ISA. Preserve account-specific policies, pair plan and settings revision checks.
- Unified dashboard summary currently routes US symbols separately; do not silently change existing CONY pause or legacy review labels.

## Integration order
1. Inventory existing tests and establish parity fixtures for each route.
2. Reuse existing market-specific calendar and audited history validators behind a common interface; never substitute raw prices for adjusted history.
3. Separate technical metrics, strategy profile and account/user constraints. Unknown profile or missing evidence stays WAIT.
4. Shadow comparison only before runtime migration. Preserve existing reasons and reference dates; no orders, storage writes, new network requests or costs.
5. Validate KR/US/new/archived/duplicate holdings, missing data, settings, caps, pause and review-only sell. Only then consider UI migration.

Baseline: CI 51892864706 passed before this documentation-only change. Actual device persistence, live integration and both cumulative PDFs remain pending.

## Step 6 — shared daily evidence (development only)
- Implemented `auditAnalysisHistory({market,symbol,history,daily,quote,now})` in the existing dashboard module. KR and US use the same result contract (ok/reason/date, bars on success), not the same calendar or provenance assumptions. KR requires a separately confirmed close supplied by the existing caller, exact 40 completed sessions and matching last close; conflicting duplicate dates reject. US requires a cached exact expected date, 40 split-adjusted sessions, raw valuation provenance, independent metric reconciliation and existing SPCX listing guard.
- Reused the internal validators in existing KR chart projection, US legacy chart bridge and JEPQ direction. JEPQ wait reasons preserved. The new-US reference MA display path has a deliberately different pre-existing contract and is unchanged; never use its display availability as strategy evidence. Historical replay retains its prior-date diagnostic contract. No new runtime import, action, UI, network, storage, policy or settings changes.
- Synthetic regression: existing dashboard suite plus generic US/KR identity, exact date, missing session, conflicting duplicate, wrong close, tampered metrics, unsupported market, input immutability and JEPQ wait-reason checks passed locally. Full isolated CI to be checked against the resulting commit; actual live data is not validated. Next: separate strategy profiles from evidence and account constraints, with unknown strategies remaining WAIT. Both cumulative PDFs remain pending.

## Step 7 — strategy profile separation (development only)
- Baseline step 6: 39f772d4bf9817e7183fee9c3397697349bc9782, CI 51897503975 success. `resolveAnalysisProfile` is a pure canonical account/market/venue/symbol router. It returns immutable strategy metadata and a separate account-policy identifier, not a trade permission or verified holding. Existing SCHD/SPYM share legacy strategy, AGNC retains mortgage REIT review, CONY retains distinct historical replay pause (live owner-plan routing unchanged), SPCX reference-only, JEPQ distinct direction rule. ISA linked REIT, SOL, growth, SOFR schedule and TR watch stay on the existing ISA plan. Toss KR preserves its account-wide recovery review, not buy permission. Unassigned US/ISA profile routes to WAIT; mismatched account/identity also waits.
- Moved existing JEPQ technical constants without changing thresholds, reasons or guards. Historical US scenario resolves legacy engine IDs through the profile; existing cap, basis, FX, and engine gates are unchanged. No new live routing, no duplicated trading formulas, no new API, no order or storage action. Historical replay is distinct from a live signal; future shadow integration must independently confirm registry/holdings/evidence/settings and keep account-wide and multi-instrument conditions.
- Local dashboard regression: 43 PASS groups including profile identity, unknown and cross-market guard, cross-account profile difference, no engine invocation for unsupported routes, unchanged reviewed sell result and existing JEPQ tests. Full CI pending at commit, actual live data and cumulative PDF pair pending. Next: read-only shadow integration.
