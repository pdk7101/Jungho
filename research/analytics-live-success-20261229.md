# IEUM INVEST — Analytics live acceptance

User screenshot confirms successful account Analytics estimate after v7 production change redirect:'manual' (active code version 5134be4d before enabling diagnostic). v6 globalThis.fetch alone did not resolve failure. Exact runtime exception not captured; redirect compatibility is supported by observed outcome, not conclusively proven.

- UTC window 2026-12-28; queriedThrough 2026-12-28T19:18:05.685Z (KST 2026-12-29 04:18:05.685).
- Reads 62289; writes 498; estimate only, execution not authorized.
- UI shows auto sync completed, valuation KR 10/10 US 5/5; signal freshness remains unconfirmed.
- CI 52364958143 passed; recovery branch recovery/ieum-analytics-redirect-20261229.
- Diagnostic flag must return false after acceptance; restoration not yet confirmed.
- No collection expansion approved. Account estimates are not atomic quota reservations. Existing investment data and PDFs remain untouched.
