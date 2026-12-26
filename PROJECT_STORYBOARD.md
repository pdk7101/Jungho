# IEUM INVEST master storyboard
Owner and author: 박정호. AI assistant: 이음.
2026-12-26. Initial consolidated roadmap; statuses are not production certification.
Read PROJECT_RULES.md, PROJECT_HANDOFF.md, SUCCESS_BASELINES.md and V17_DEPLOYMENT_CHECKLIST.md before changes.
Every new owner requirement gets a stable ID, dependencies, status, acceptance criteria and evidence. Never silently drop requirements. Reconcile this initial inventory against earlier records and PDFs before declaring completeness.
| ID | Requirement / acceptance gate | Status |
|---|---|---|
| S01 | Preserve records, credentials, existing successful behavior; impact review and regression before changes | ongoing |
| S02 | KR/US exact completed session closes, dynamic registered instruments, automatic calendar | partial; live checks pending |
| S03 | Phone collection with PC off, secure keys, screen-off reliability | device/signing verification pending |
| S04 | Cross-device sync, preserve local drafts, no repeated key entry | candidate tested; device pending |
| S05 | Free quota, retries, alerts, retention with verified backup; no additional cost | research/partial; live verification pending |
| S06 | Canonical registry, account separation, holdings, valuation, dividends | existing baseline; regression required |
| S07 | 252 verified sessions, adjusted history, technical metrics | synthetic CI 51902464647 success; actual history pending |
| S08 | All instrument types technical BUY/WAIT/STOP, including CONY/SPCX; identity and type verified | provisional rules CI 51903147000 success; registry bridge CI 51903398699 pending; actual classification/backtest pending |
| S09 | Technical result separate from owner pause, caps, account constraints, sell review; no order execution | next 10-5 |
| S10 | Signal colors blue BUY, green WAIT, red STOP; accessible text and responsive layout; no extra buttons | pending UI integration |
| S11 | Regular/opportunity accumulation, prior-close reservation guidance, whole-share constraints, monthly budget | research; validation pending |
| S12 | Dividend reinvestment and adjustable 1–50 year projections, principal/assets/shares/net cash flow/goal year | research; integration pending |
| S13 | Discovery: industry, candidates, financial/risk, valuation/timing, long-term rules | planned |
| S14 | Actual data backtests, costs/FX/dividends, failure cases, real devices, full regression | pending |
| S15 | IEUM INVEST branding, logo, Android/monitor/web, name clearance | provisional; release pending |
| S16 | Two cumulative PDFs, logical chapter order, owner credit, white graphs, real examples, formulas, full rendering | v0.28 baseline; updates pending |
| S17 | Separate production authorization, rollback and final verification | pending |
Current execution: 10-4 registry technical routing CI; then 10-5 policy separation, 10-6 signal UI, 10-7 regression, 10-8 cumulative PDFs. Follow dependencies rather than table row order alone. Synthetic success is not actual market validation. No production or order authorization.
