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
| S08 | All instrument types technical BUY/WAIT/STOP, including CONY/SPCX; identity and type verified | provisional rules CI 51903147000 success; registry bridge CI 51903398699 success; actual classification/backtest pending |
| S09 | Technical result separate from owner pause, caps, account constraints, sell review; no order execution | research matrix CI 51904163657 success; actual account policy adapter pending |
| S10 | Signal colors blue BUY, green WAIT, red STOP; accessible text and responsive layout; no extra buttons | isolated preview browser CI 51904866443 success; runtime integration and devices pending |
| S11 | Regular/opportunity accumulation, prior-close reservation guidance, whole-share constraints, monthly budget | research; validation pending |
| S12 | Dividend reinvestment and adjustable 1–50 year projections, principal/assets/shares/net cash flow/goal year | research; integration pending |
| S13 | Discovery: industry, candidates, financial/risk, valuation/timing, long-term rules | planned |
| S14 | Actual data backtests, costs/FX/dividends, failure cases, real devices, full regression | pending |
| S15 | IEUM INVEST branding, logo, Android/monitor/web, name clearance | provisional; release pending |
| S16 | Two cumulative PDFs, logical chapter order, owner credit, white graphs, real examples, formulas, full rendering | v0.29 pagination corrected; editorial audit pending |
| S17 | Separate production authorization, rollback and final verification | pending |
Current execution: 11-1 actual inventory recorded; 11-2 existing backfill/provider review before collection. Follow dependencies rather than table row order alone. Synthetic success is not actual market validation. No production or order authorization.

## S13 — Investment discovery (planned)
- S13.1 Industry selection: growth, capital flows, outlook, evidence and risks.
- S13.2 Candidate discovery: domestic/US stocks and ETFs, competitive position, product identity and structure.
- S13.3 Financial/risk verification: revenue, operating profit, debt, cash flow, and asset-type-specific evidence; missing evidence explicit.
- S13.4 Valuation and entry timing: fundamental valuation separately from verified technical direction; reuse S07–S09.
- S13.5 Long-term investment criteria: horizon, accumulation, risk and review conditions; no automatic purchase or sale.
Acceptance: explain inclusion/exclusion and sources, dates, limitations; compare candidates, avoid duplicate exposure, allow user-approved watchlist/registry addition without altering holdings. Validate on actual historical data without lookahead, document both PDFs. Dependencies: verified data and technical engine; fundamental evidence and discovery data availability/free quota must be assessed before implementation. No claim of completed discovery.

## S16 v0.29 review checkpoint
Both cumulative PDFs: 76 pages each. Duplicate outer footer numbering corrected; all 152 pages rendered, sequential outer footers verified, body above y=840 unchanged by text and pixel comparison against v0.29 review. Historical source footers retained. Full editorial audit, real market examples and publication readiness remain pending. Next stage 11 actual evidence validation; S13 discovery remains planned.

## 11-1 / S07 actual inventory — 2026-12-26 KST
Owner supplied D1 console screenshots, read-only queries. KR jungho-portfolio-sync.kr_daily_history_v17: 003280=44,0131V0=70,0167B0=70,0229F0=46,228810=46,278530=70,321370=44,329200=70,455030=70,469070=70; total 600 rows. US jungho-v17.us_daily_v17: AGNC,CONY,JEPQ,SCHD,SPCX,SPYM each 40 bars, total 240. All latest dates 20261224. Combined 840/4032 nominal target, gap 3192; counts only, not verified sessions or listing eligibility. jungho-kr-candidate contains kr_mobile_candidate_v17, not long history. D1 account screenshot daily reads 30.52k/5M, writes 64/100k, storage 249.86kB/5GB; provider quotas separate. Next inspect existing backfill and provider constraints before collection; no production writes or new database authorized. S13 retained.

## S05.1 rolling retention — owner discussion 2026-12-26
Keep latest close collection first, no paid upgrade, no unconditional deletion. Proposed 500 daily sessions, 260 weekly, 120 monthly and all annual bars; 252 verified daily sessions remain minimum for long indicators. These retention horizons and 70% monitoring threshold are proposals, not production settings. Existing storageRetention review gate already warns at 80%, critical at 90%, requires fresh verified free quota and backup, only suggests temporary/superseded records, never deletes. Preserve raw historical evidence needed for backtests; aggregate bars cannot restore daily data. Before any future rolling deletion verify replacement, aggregate completeness, backup restoration, dependencies and explicit approval. Provider quotas and D1 read/write/storage budgets separate. No production changes. Next inspect existing KR backfill and US provider fetch paths, listing eligibility and request budgets before 11-2 collection.

## 11-2A KR backfill source audit
kr-history-backfill-v17.mjs blob 9682a2ffa9fbe181b352eb2b7647fc0678925cab: fixed six symbols, stop at 40 rows each, pages 1–4. private-portfolio-sync-auto-history-candidate-v17.js blob 0ff36ec349fbe83efd58f8cf990a63cc44f91622: count last 100 calendar days, cache GET LIMIT 60, insert ON CONFLICT DO NOTHING, latest valuation before optional backfill, authorization gates. private-krx-extra-history-candidate-v17.js blob d6ff382f0cb58c1890b886fa08cb5ea288ce2a76: targeted repair rejects dates older than 100 calendar days; existing provider auth/rate-limit handling. Candidate source audit only, active deployed version not verified. Do not merely raise 40 to 252: coordinate provider date bounds, canonical registry/venue routing, verified historical calendars/listing eligibility, adjustment provenance, quota and separate analysis read path. Keep legacy latest close/60-bar endpoint intact. Next audit US collector and existing probe; no provider calls, runtime or DB changes.

## 11-2B US collector source audit
private-us-scheduled-worker-v17.js blob 986a36bfff1f05606669a36dbe286dd0a3d8451e: Alpaca SIP raw/split paired requests, 100-calendar-day window, limit 1000, rejects next_page_token, analyzeDaily retains last 40, one payload per symbol in us_daily_v17, batch 3, 429 deferral 30 minutes, existing retry and prior payload protection. research/us-history-archive.mjs blob b2547f7de3d36ac7c856f3b8d05e33bc237324e9 already stages 40 paired bars with independently verified adjustment revision, no writes. Existing probe workflow blob 3c6ff68b19b6083618b49d64a0dd2a0e81ec8e1f previously verified 6/6 paired 40 bars, not long history entitlement. Keep legacy payload/parser/schedule intact; reuse archive validation and separate bounded historical fetch path, verify historical calendar, listing identity, adjustment revision, provider quota and pagination before actual requests. No live calls or writes. Next 11-2C verify provider constraints and listing eligibility; no new paid service.

## 11-2C provider policy review — 2026-12-26
KRX official https://openapi.krx.co.kr/ announces planned termination Q1 2027 and migration to data.go.kr. Prioritize parallel replacement validation before KR expansion. Existing production collector untouched. KRX terms cap 10000 requests/key/day, annual renewal and restrict use after contract termination; assess retention/licensing. History since 2010 subject to product availability. Alpaca Basic official FAQ permits historical SIP end at least 15 minutes old; historical calls 200/min, history since 2016. Actual account entitlement, listing dates and adjustment revision unverified. Next validate data.go.kr stock/ETF endpoints, quotas, timing and schema, bounded US historical probe. No paid upgrade, production changes or deletion.

## 11-2D public data replacement review
Official FSC data.go.kr stock 15094808 and securities products 15094806, V3 REST JSON/XML, free catalog, ETF OHLCV, developer quota 10000 (ETF documentation). FSC publishes next business day after 13:00, too late for next opening decision. Reject as sole latest-close replacement; candidate for historical backfill and delayed reconciliation only. Verify actual key, historical coverage, stock/ETF identity, adjustment basis, pagination and licensing before collection. Next inspect existing KIS candidate and mobile collector for timely free latest close; preserve current KRX route until replacement proven. No runtime changes, calls or deletion.

## 11-2E reuse audit and correction
KIS_KR_FALLBACK_CANDIDATE.md and KR_CLOSE_SOURCE_GATE.md explicitly exclude KIS/new accounts, EODHD, fixed-IP paid infrastructure and unauthorized scraping; prior suggestion to revisit KIS corrected. Android pilot branch receiver blob cd87e2a42e4b8d16891ffe7fb02aeb9ecb0ff1ac accepts exactly six symbols, one date, after 18 KST for same day, isolated candidate DB, idempotent duplicates/conflict rejection; verified/calendarConfirmed/regularSessionConfirmed/signalEligible all false. Cannot treat as official latest-close replacement. Android update document blob f427181420315dec2588cc5622384ac48729e4e7 requires signing continuity; unsigned APK not installable as update. Actual installed version, unattended collection and full registry coverage unverified. Next inspect Android scheduling and existing evidence; keep phone-dependent route supplemental, not proof of independent server collection. Historical public data route remains separate; latest-close replacement unresolved. No operational changes, credentials or calls. PDFs pending; prior v0.29 checkpoint claims require independent file verification.
