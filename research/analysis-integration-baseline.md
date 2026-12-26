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
