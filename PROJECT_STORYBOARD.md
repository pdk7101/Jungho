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

## 11-2F Android background collection audit
Pilot branch development/v17-android-collector-pilot: CollectionWorker.java 09be3102ed8e098ce3572e399577b875e31ab9cc, TradeDates.java c21f1a8937a0af29f7c7e21cd1ae3d730e41a420, MainActivity.java acde5404beaf15ec13b9c82e1b479cec16cd9f9a, Collector.java 5846090be75cffe6da9c542de1759ad6b61e7ae3. Existing opt-in unique hourly WorkManager with unmetered network constraint, validated Wi-Fi/no VPN, encrypted vault, same-day after 18 KST else previous weekday, success receipt required before done_date. README previous-weekday-only description is stale relative to source. Failures in automatic mode return success to scheduler and can recur next period; no bounded provider-specific retry budget shown. No verified exchange holidays, missed-date repair, full registry or verified signal eligibility. Android timing not guaranteed, registered IP may be required, reboot unlock and force-stop/device restrictions remain. No actual device test or installed-version proof. Reuse existing scheduler; do not modify device or promote candidates. Next inspect verified calendar and isolated historical collection planner; mobile route supplemental, independent server latest-close replacement remains unresolved. No production changes or PDF update.

## 11-3A shared history planner audit
Existing historyReadiness checks sorted valid dates and exact latest 252 sessions; planHistory round-robins newest missing dates; registryHistoryPlan deduplicates market/symbol and checks canonical holdings; providerHistoryGate reserves independent provider quotas and shared storage. KR krHistorySessions is limited to 40 sessions/100 calendar days; reviewed planned schedule only 2026-09-28 through 2027-01-31, not 252 actual sessions. Do not extrapolate weekdays. Existing readiness does not reject stored off-calendar dates within window, nor distinguish prelisting sessions; caller verification flags are not independent evidence. Existing budget counts one request per symbol/date, not actual KR market/day batch or US raw/split range/page costs. Next implement isolated listing-aware inventory and provider request-cost mapping with synthetic regression, then obtain verified historical calendar and actual provider evidence. Keep existing 40-bar runtime intact; no live calls, writes, deletion or PDF update. Stage 11-3 here is preparatory algorithm review, actual metrics validation remains pending.


## 11-3B listing-aware missing-session inventory — 2026-12-26 KST
Added isolated research/listing-aware-history.mjs and scripts/verify-research-listing-aware-history.mjs. Canonical identity/venue, caller-attested actual historical calendar and listing/inventory provenance required; sorted valid 252-session minimum, listing date eligibility, off-calendar/prelisting/future/duplicate rejection, missing dates only after listing; recent listing stays WAIT even with all eligible dates present. Complete date inventory is not validated OHLCV or analysis readiness. Retains older data, no deletion, network, order, signal or production changes. Local legacy 13 + new 34 synthetic cases passed; new CI step added, full CI pending. Next 11-3C provider-specific request cost mapping (KR venue/session batch, US raw/split/range/page) and then independent actual-calendar/listing evidence. Cumulative PDF update pending validation.

### 11-3B verification closure
Code commit 00dd1fad463cd0f8649975860deae27ce1af8a24: [Actions 51910178982](https://github.com/pdk7101/Jungho/actions/runs/51910178982) completed/success, existing V16 regression, legacy and new research inventory, validation bundle and synthetic browser smoke steps all successful. Local 13+34 cases. Cumulative technical and textbook v0.30_review PDFs saved in Library /IEUM INVEST, 80 pages each; 75 prior body pages text preserved, 4 inserted at chapters 7/8/10, updated cover/TOC/footer, full-page thumbnails and new-page CJK visual inspection. Prior PDF statements retained as historical checkpoints. No live collection, calendar/listing provenance verification, actual device or runtime integration. Next stage 11-3C provider-cost mapping; no production or data deletion.


## 11-3C provider request-cost model — 2026-12-26 KST
Isolated research/provider-request-cost.mjs reuses listingAwareHistory; rejects duplicate/unknown/invalid identity or dates, groups KRX by verified venue/session (single-page bound, one call); ALPACA single-symbol newest-first ranges at most 100 inclusive calendar days, reserves raw and split page caps separately, no unreserved retry, stop at page cap (future execution guard, not implemented fetch). Exact target missing dates separated from returned range. Caller-attested routing/bounds, complete free-only quota windows, current snapshot/reset, rate-limit status, reserve/maxBatch; KRX day and ALPACA minute mandatory, additional applicable windows checked, independent provider budget, atomic pair reservation and deferral. No live endpoint, entitlement, storage sufficiency, page-count or rate-limit proof; no execution/DB/deletion/order. Local 32 new + 34 listing + 13 legacy synthetic tests passed. Full CI pending; PDF checkpoint pending. Next 11-4A independently verify actual historical calendars/listing dates then provider coverage and price basis, storage integration and real evidence; no production change.

### 11-3C verification closure
Code commit fdacef128f41394a3d2e9e8754f70543d6f28981: [Actions 51912713115](https://github.com/pdk7101/Jungho/actions/runs/51912713115) completed/success; new provider request-cost, existing V16, listing-aware, remaining suite, synthetic browser and validation bundle successful. 32+34+13 local synthetic cases. Both cumulative v0.31_review PDFs saved in /IEUM INVEST, 82 pages each; 79 prior body pages text preserved, 2 pages inserted in chapter 7, updated TOC/footer, all rendered and new pages inspected. No paid plan, live API use, account entitlement or quota proof, storage/write, production change or order. Next 11-4A: independently verify actual historical exchange calendar and listing evidence; distinguish scheduled sessions from actual market evidence and do not fabricate missing dates.


## 11-4A1 historical calendar and listing evidence checkpoint — 2026-12-26 KST
Public source snapshot research/historical-evidence-20261226.json records 252 US broad-market observed dates 20251224–20261224: FRED/SP500 actual nonmissing index-close dates through 20261223 plus Cboe consolidated positive NYSE, Nasdaq, NYSE Arca volume on 20261224; 247 2026 dates match existing scheduled calendar. No index prices retained. This is not complete venue-specific regular-session or instrument-bar verification. KR actual 20261224 closing KOSPI/KOSDAQ from BOK ECOS, KRX year-end schedule (planned only); full KR 252 actual sessions not obtainable in this review, no weekday inference. 16 public instrument identities with date/source/type: 8 KR primary explicit listing, 2 KR secondary listing dates, SPCX Nasdaq first trade 20260612 (136 market-observed days, 116 prior dates excluded provisionally), AGNC/JEPQ announced start, CONY launch, SCHD fund inception, SPYM SPLG ticker-change 20251031. JEPQ class inception differs from listing; CONY inception differs from launch; SPYM inception differs from ticker-change. All records explicitly verified:false for runtime; not evidence of actual broker instrument mapping, listing continuity, OHLCV completeness or trade eligibility. 18 local deterministic evidence tests passed; CI and cumulative PDFs pending. 11-4A remains partial; next 11-4A2 retrieve actual KR historical index/session export and primary exact listing documents for two KR candidates, corroborate US venue and ticker continuity, then 11-4B bounded history evidence/quality. No production, paid data/API, credentials, orders or deletion.


### 11-4A1 verification closure — 2026-12-26 KST
Code commit 967b15e3cbd26a632ab82d58e490a6a2a86d1720: [Actions 51913548731](https://github.com/pdk7101/Jungho/actions/runs/51913548731) completed successfully; 18 deterministic historical evidence checks passed. Public evidence only; all evidence remains runtime verified=false. US 252 market-observed dates, not individual security OHLCV; Korea full actual session dates and two primary listing records are unresolved. PDFs v0.32 (technical and textbook) each 85 pages, previous 81 body pages preserved, 3 chapter-08 pages integrated, TOC and pagination updated; all pages rendered and new pages visually checked. Library saves succeeded. No production deployment, DB/schedule/credential/order/provider-cost changes. Stage 11-4A is PARTIAL; next 11-4A2: official Korean actual session history and remaining listing/identity primary evidence; no extrapolation and no operational activation.


## 11-4A2 Korean market observations and listing/venue evidence — 2026-12-26 KST
KRX data portal cloud access returned HTTP 403; alternative official Bank of Korea Financial/Economic Snapshot A3 chart 858 XLSX downloaded, KRX compiler, daily source through 20261223. SHA-256 recorded; 281 matching positive KOSPI/KOSDAQ dates in 20251101–20261223, last 251 plus ECOS closing 20261224 give 252 observations 20251215–20261224 (241 in 2026). No index values or source workbook retained in Git; no inferred dates. Primary issuer/KIND evidence resolves 0131V0 20251125 and KRX new listing notice corroborates 0229F0 20260901; ten KR listing-date records have primary evidence. 0229F0 79 post-listing observed market dates, 0167B0 193; not actual instrument bars. US current venues confirmed for six instruments; SPYM/SPLG issuer rename + SEC prior and issuer current CUSIP/ISIN match; no provider alias automation. All runtime verified=false. 22 new + 18 old local deterministic checks pass; existing scheduled-calendar overlap cross-check. Evidence only, no operating UI/DB/API/schedule/order/production edits or purchases. US venue-specific regular-session coverage and actual broker instrument mapping/price adjustment/entitlement remain unverified; next 11-4B bounded actual history evidence with explicit unresolved venue/session constraints. CI and cumulative v0.33 PDFs pending.


### 11-4A2 verification closure — 2026-12-26 KST
Research commit 834d01cdad69182465c6df92b275c3c494d6173a: [Actions 51914456777](https://github.com/pdk7101/Jungho/actions/runs/51914456777) completed/success. Local 22 new + 18 previous checks. Both cumulative v0.33 review PDFs saved in /IEUM INVEST, 87 pages each; 84 prior body pages text preserved, 2 pages integrated in chapter 8, TOC/footer updated, all pages rendered and new pages visually checked. KR 252 market-observed dates and two listing-source gaps resolved; six US current venue sources and SPYM identity continuity evidence recorded, not confirmed historic venue-specific sessions or provider mapping. 11-4A2 research checkpoint complete; next 11-4B actual bounded per-instrument OHLCV evidence and source/price-basis review, US historical venue calendar limits remain explicit. No live operational activation, DB, schedules, orders, credentials or new costs.


## 11-4B1 bounded actual public OHLCV reference review — 2026-12-26 KST
Added isolated reference-bar-review.mjs and source summary reference-bar-evidence-20261226.json. Public displayed samples 3 dates each: SCHD and JEPQ 20261222–24; SOL 0167B0 20261221–23 (Dec 24 after-hours snapshot excluded from daily OHLCV sample). Nine primary full OHLCV rows shape/date checked; two US comparison sources full OHLCV, KR comparison close/volume only. All 9 closes match; volume differs 8/9; SCHD all OHLC match, JEPQ open 1/high 1/low 2 field differences, SOL comparison OHL unavailable. SCHD issuer volume corroboration, SOL issuer market price vs NAV distinction. Source URLs, field counts, dates and normalized input hashes retained, no bulk quote rows committed. Public displays may share upstream providers; not verified API feed/adjustment/session/entitlement. Alpaca v2 raw/split/dividend/spin-off/all, asof and page token official docs and historical SIP delay rule; KRX ETF endpoint field and AUTH_KEY requirement, no actual account/API use or cost. Review rejects invalid/duplicate/prelisting/off-observed/mismatched dates and identity/currency/shape; compares exactly, no tolerance or auto repair; no verified flags, signals, requests, writes, orders/deletions. Local 34 synthetic + 18 observed-summary integrity checks pass; CI and v0.34 PDF pending. 11-4B is partial; next 11-4B2 provider-specific authorized raw/split and KR full dated history evidence, entitlement and revision checks; US historic venue coverage unresolved. No production changes.


### 11-4B1 verification closure — 2026-12-26 KST
Research commit c3daf9fee7343d043dd5f5eea34ba0ae6e19f046; Actions #819 (51915229488) success. 34 synthetic + 18 observed-summary integrity checks passed. Both cumulative v0.34 review PDFs saved /IEUM INVEST, each 89 pages; 86 prior body pages preserved; 2 inserted in chapter 9; TOC, footer and full render checked. Nine public reference rows: 9/9 closes and 1/9 volumes agree; not operationally verified. 11-4B partial; next 11-4B2 authorized actual provider raw/split and KR history, provenance, session and entitlement. No production, DB, order, credential, schedule, paid API or deletion changes.


## 11-4B2 offline provider intake — 2026-12-26 KST
Read existing rules/baselines/storyboard. Git KRX history six empty arrays at checked development and main; private storage unknown. Existing US update script uses unofficial 40-bar history, not authorized raw/split. Alpaca v2 SIP-only intake (same symbol, asof, batch, page chain, UTC/ET dates, price/volume, raw/split coverage and differences); KRX ETF trade OHLCV mapping, NAV excluded, adjustment unspecified; explicit caller-attested free/private-use entitlement and expected dates. All output unverified/analysisReady=false; no provider revision/authentication, sessions or corporate-action proof. No credentials, provider requests or operating changes. 44 new synthetic checks, 34 reference + 18 observation integrity + 32 cost regression checks pass locally. See research/provider-history-intake-20261226.md. Actual authorized exports and rights are BLOCKED, not a completed 11-4B2; validate in owner's authorized environment before any further real history integration. CI and cumulative PDF pending.


### 11-4B2 checkpoint closure — 2026-12-26 KST
Code commit 64db4d91f6527c7c849d7a569116d00b5b4a3b4d, Actions #821 (51915959813) completed/success. 44 new + 34 reference + 18 observation-summary + 32 cost local checks passed. Both cumulative v0.35 review PDFs saved /IEUM INVEST, 91 pages each; 88 prior body pages preserved, 2 pages inserted chapter 9, all pages rendered, TOC/footer and new Korean pages inspected. Offline intake implementation complete; actual official entitlement/response verification BLOCKED, stage 11-4B2 remains partial. Next obtain existing provider approval/status and sanitized real response in authorized private environment, no credentials in chat, no paid plan, no synthetic-only substitutes, no deployment or operational changes. See research/provider-history-intake-20261226.md.


## 11-4B2 SCHD bounded live access probe — 2026-12-26 KST
Owner-provided Alpaca dashboard screenshots identify existing Paper Trading account and Basic subscription (no upgrade). Reuse existing development-only us-exact-close-probe workflow and existing GitHub probe secret bindings (no secret values read; identity linkage to screenshot not independently proven). Historical single-symbol SCHD SIP raw/split, four windows <=100 calendar days each, max eight requests, explicit v2/asof, no retries or page continuation, stop on any non-2xx or invalid date/shape, check against 252 broad-market observed dates. Only counts/response status and normalized hashes, never raw quotes or credentials. No production, D1, schedule, main, orders or new cost. Source syntax passed; live probe pending. Actual session coverage, corporate actions, adjustment revision and retained-data permission still not confirmed. KR official response remains outstanding.


### 2026-12-26 KST — 11-4B2 actual SCHD historical provider probe (partial gate)
- Development-only commit 04e2f2b9310d2e6bf7e6555fc6d31690487dea1d; existing secret bindings reused, no keys disclosed, no new subscription or spend authorized, no production DB/order/schedule/main changes.
- GitHub Actions isolated probe #11: https://github.com/pdk7101/Jungho/actions/runs/51917745713 (job 160517518007, success 16:49 KST). Actual Alpaca raw/split GETs 8/8 HTTP 200, four windows over 2025-12-24 through 2026-12-24, each series counts 68/69/71/44 = 252. Observed-date fixture matched, pairs 252, differences 0, missing 0; normalized SHA256 both b2ec75b74c9d1ac2080c558e64cca53550562a86e255530b5f45ddbd9ad033dd. Only validation counts/digest retained, no raw market data persisted. This does not certify regular-session semantics, adjustment events, revisions, retention/redistribution rights, or account screenshot identity.
- Full regression CI #823: https://github.com/pdk7101/Jungho/actions/runs/51917745766 passed.
- Cumulative technical/textbook v0.36 review, 92 pages each, saved in IEUM INVEST Library; prior 90 body pages text preserved, new evidence on page 38. IDs: libfile_fde3_f-25f7ead318f081918d85ef23a1cfbd37_dd8f20e818a48191b29c4823a827ac29 and libfile_fde3_f-5e511205a3e881919504216783b31bc1_dd8f20e818a48191b29c4823a827ac29.
- Next gates: bounded other-US-symbol coverage (AGNC/SPYM/JEPQ/CONY/SPCX with actual listing/identity and history checks), Korean actual provider history separately, contract/retention/corporate-action checks before operational integration. No signal or deployment promotion.

### 2026-12-26 KST — 11-4B2 additional US live history coverage (partial gate)
- Development-only code commit 2e4a7237f6b99055ef7b87dca3ee087bea589152, existing SCHD script preserved, added scripts/probe-us-additional-history.mjs and switched only isolated probe workflow. Existing secret bindings; no read of key values, no subscriptions, no production changes. 36 GET hard cap, no retries or extra pages; no orders, DB, scheduled job or main changes.
- Actual provider probe Actions #12 https://github.com/pdk7101/Jungho/actions/runs/51918257133 job 160519154444 successful at 16:54 KST, 36/36 HTTP 200. AGNC, SPYM, JEPQ, CONY each 252 raw/split/paired, SPCX 136 each, total 1,144 pairs this run and 1,396 incl prior SCHD; zero missing, zero OHLCV raw/split differences for this period. SPCX pre-first-trade 116 observations excluded, not missing; 64 more completed sessions required for MA200. SPYM queried after published ticker-change date. ASOF/symbol response is not provider security identity confirmation. No raw prices persisted.
- Local mock: normal, HTTP 429, missing, duplicate, unexpected page token checks passed as expected (mock not provider evidence). Full regression #825 https://github.com/pdk7101/Jungho/actions/runs/51918257195 success.
- Per-symbol normalized raw/split digest equality:
- AGNC raw sha256 3bf5b84927bc21a1d044e9cbb9e0328e607b263e041dbd04b853bbdc2a869949 split sha256 3bf5b84927bc21a1d044e9cbb9e0328e607b263e041dbd04b853bbdc2a869949
- SPYM raw sha256 ae4ac97ebc85ccfd921937c6a560332f1ac9322201723242da95f333c902ebb4 split sha256 ae4ac97ebc85ccfd921937c6a560332f1ac9322201723242da95f333c902ebb4
- JEPQ raw sha256 ecbe6227a969d3cf7c2503faf1d870b42e91d6ff01173074db0afa1a87115278 split sha256 ecbe6227a969d3cf7c2503faf1d870b42e91d6ff01173074db0afa1a87115278
- CONY raw sha256 7de54025e59e6eb371309339f34040d499fb442a69766a06ff00c03674078e9f split sha256 7de54025e59e6eb371309339f34040d499fb442a69766a06ff00c03674078e9f
- SPCX raw sha256 a5f0908fe3d8a89ec8f391bae91f6bd1a50dab9659aec2ac5964cd0d5bd21275 split sha256 a5f0908fe3d8a89ec8f391bae91f6bd1a50dab9659aec2ac5964cd0d5bd21275
- Next: Korean official authorized API response via existing free entitlement, then verify provider identity/session scope, corporate action events/revisions and storage/use rights before operational integration. All runtime verified flags remain false; no signal promotion. No new paid plan.
- Both cumulative v0.37 review PDFs saved in IEUM INVEST Library, 93 pages each; prior 91 body pages preserved, new page 39 in chapter 9, complete render, cover/new page inspected. Library IDs libfile_fde3_f-1a6e6022723c8191818a7fed806b1c4e_dd8f20e818a48191b29c4823a827ac29, libfile_fde3_f-f4b888b487e48191813f4a539b2424e7_dd8f20e818a48191b29c4823a827ac29.

### 2026-12-26 KST — 11-4B2 Korea live sample and mandatory provider transition (partial gate)
- Isolated development commit b220a0e99625ffe7a13e943957326f39f5da807e, existing KRX_AUTH_KEY binding reused; old success logic preserved in history; no credentials disclosed or changed. Exact 3 observed dates across 3 venues, 9 GET hard cap, no retries, no orders, DB, schedule, dashboard or main changes. Actual Actions #9 https://github.com/pdk7101/Jungho/actions/runs/51918788014, job 160520894501 at 17:00 KST: 9/9 HTTP 200, 27/27 eligible sample OHLCV, invalid 0; three pre-listing combinations excluded; complete 252 per instrument not obtained. Raw data not persisted. Regression #827 https://github.com/pdk7101/Jungho/actions/runs/51918788115 success.
- Source/coverage evidence:
- RESULT KRX-ETF 20251215 sourceRows 1051 valid 6 expected 6 invalid 0 sha256 102131169570a269d3500510dfab6df9393ac4ced74c623716f5bf6d19dbf582
- RESULT KOSPI 20251215 sourceRows 958 valid 1 expected 1 invalid 0 sha256 b4747c0e449a779348987e919bbf888f94bc093a9080b13b7ebc75f2c2bbbeaf
- RESULT KOSDAQ 20251215 sourceRows 1821 valid 1 expected 1 invalid 0 sha256 5d3e35d98f9183f026fdd6a3938d2c82449fe13032845f6943d1588058b3343e
- RESULT KRX-ETF 20260626 sourceRows 1142 valid 7 expected 7 invalid 0 sha256 b6120e9d1a6eec680e01e0701d4f34a0a76a16f83fb60abf63e18075f5500043
- RESULT KOSPI 20260626 sourceRows 946 valid 1 expected 1 invalid 0 sha256 9cc44a90d96aa14bc68bfa717bd7efb97d151bd666c4d175d43ce7e0fbc2e5b9
- RESULT KOSDAQ 20260626 sourceRows 1822 valid 1 expected 1 invalid 0 sha256 053caf11b6841b80d3d882fcab1b24c2b2e564f5d5ff734f38804ffe05852921
- RESULT KRX-ETF 20261224 sourceRows 1206 valid 8 expected 8 invalid 0 sha256 3b1d682b1970cbe77ec27698a741c7dbf2e63e221a9872d3647154c272dc109c
- RESULT KOSPI 20261224 sourceRows 934 valid 1 expected 1 invalid 0 sha256 a2d51750accbcaf93e430c36acc11bf63cb6de94dde93ab7d39b7551034e07d0
- RESULT KOSDAQ 20261224 sourceRows 1841 valid 1 expected 1 invalid 0 sha256 c1b3bab2f6fe24b89be84c14b1ca88e24b830f20e728c72e59cd115812a7519b
- SYMBOL 329200 valid 3 expected 3
- SYMBOL 0167B0 valid 2 expected 2
- SYMBOL 469070 valid 3 expected 3
- SYMBOL 0131V0 valid 3 expected 3
- SYMBOL 455030 valid 3 expected 3
- SYMBOL 278530 valid 3 expected 3
- SYMBOL 0229F0 valid 1 expected 1
- SYMBOL 228810 valid 3 expected 3
- SYMBOL 003280 valid 3 expected 3
- SYMBOL 321370 valid 3 expected 3
- TOTAL verified 27 expected 27 calls 9 invalid 0 sample only; no raw rows stored
- NEW critical official provider change: https://openapi.krx.co.kr/ notice dated 2026-12-14 (checked 2026-12-26): new-key issuance discontinued 2026-12-24 20:00, existing extension possible, KRX Open API termination planned 2027 Q1, precise date pending; migration to public data portal. KRX terms https://openapi.krx.co.kr/contents/OPP/INFO/OPPINFO002.jsp nominal cap 10,000/key/day, not measured remaining quota. Do not scale legacy implementation despite sample success.
- New FSC official stock https://www.data.go.kr/data/15094808/openapi.do and ETF https://www.data.go.kr/data/15094806/openapi.do (free REST JSON/XML; distinct endpoints/keys/approvals); both expressly update next business day after 13:00 KST, not a substitute for pre-open latest confirmed close. Stock docs clarify data from 2020-01-02, non-adjusted price, regular-session OHLC, all KRX volume (not other exchange); ETF scope and adjustment separately unconfirmed. Official site points to public data, but provider rights/third-party notices require review; no assumed storage rights. No verified new public data key/entitlement or actual response.
- Next gate: confirm existing account/approval or guide owner to free stock+ETF applications, securely bind without secret in chat; bounded historical new API probe and separate alternative official latest-close path meeting pre-open requirement, no paid plan, no new brokerage account, no production change. Continue 252-date coverage verification after transition choice; no signals promoted. Runtime verified flags remain false.
- Both cumulative v0.38 review PDFs saved in IEUM INVEST Library, 94 pages each; prior 92 body pages preserved, new page 40 in chapter 9, complete render, cover/new page inspected. Library IDs libfile_fde3_f-db5b1041449481919897433e3fc696de_dd8f20e818a48191b29c4823a827ac29, libfile_fde3_f-2a7f1b1234808191992847aaeb0de392_dd8f20e818a48191b29c4823a827ac29.


### 11-4B2 — Korean provider transition, partial checkpoint (2026-12-26)
Owner: 박정호; AI assistant: 이음. Handoff checkpoint 7f39ca4. Existing stage ID retained; no promotion.
| Subtask | Status | Evidence / dependency |
|---|---|---|
| Transition design | Draft recorded | 73a058c |
| Normalized bar review | Code and 15 synthetic cases registered | 019cf69, 4e2ee49 |
| Adjustment evidence review | Code and 14 synthetic cases registered | 0a1a309, 646fb3b; not adjustment calculation |
| Local execution | Prior claim recorded; independent rerun pending | c22d62f |
| Official contract | Partial | 82b3ce7, 3976b9c; detailed schema and rights unresolved |
| CI integration | Blocked | Existing #827 baseline only; workflow path lookup failed |
| New provider live probe | Pending | Free entitlement, detailed schema and secure binding required |
| Pre-open close route | Pending | Independent actual timing and identity verification |
| Full regression and PDFs | Pending | v0.38 remains current; exact committed tests and regression required |
| Runtime promotion | Not authorized | All evidence gates and separate operational approval required |
No main, production, DB, orders, schedules, credentials or paid services changed.

### GA-01 through GA-05 — general audience and free decision engine (2026-12-26)
| ID | Requirement | Dependency | Status / acceptance |
|---|---|---|---|
| GA-01 | General investor configuration and education | existing account isolation | Design recorded; multiple fictional profiles, no owner hardcoding; research/general-audience-requirements-20261226.md |
| GA-02 | Free operation gate | GA-01 | Design recorded; official quotas, rights, capacity and fallback required; research/free-operation-scope-20261226.md |
| GA-03 | Automatic decision engine | GA-01, GA-02, verified data | Design recorded; deterministic replay, unavailable state, no orders; research/free-automatic-decision-requirement-20261226.md |
| GA-04 | Instrument and horizon hypotheses | GA-03 | Draft only; research/instrument-analysis-design-20261226.md and research/technical-decision-hypotheses-20261226.md; out-of-sample tests pending |
| GA-05 | Budget and allocation | GA-01, GA-02, GA-03 | Draft only; research/accumulation-budget-design-20261226.md; budget and concurrency tests pending |
Next independent design: horizon-specific data sufficiency and shared calculation contract. 11-4B2 remains open. No runtime promotion; both cumulative PDFs pending.

### GA-04–GA-07 design refinement (2026-12-26)
- GA-04 horizon evidence fe2c166 and decision hypotheses f4a8b99; implementation and tests pending.
- GA-05 portfolio priority e9fb47a; implementation and tests pending.
- GA-06 bounded discovery 72754f4; depends on GA-02/03/04; acceptance: point-in-time universe, missing evidence, quota and rights gates; design only.
- GA-07 free execution 1aad424b116e8c36e89d7116a49cba1fbae6a785; depends on GA-02/03/06 and existing collector; acceptance: deduplication, atomic reservations, retention protection, stale state, regression; design only.
Next: isolated implementation of pure quota planning and synthetic tests, without production integration. 11-4B2 and cumulative PDFs remain pending.

### GA-08 — future free/paid service architecture
Design only; depends on GA-01/02/03/07. Evidence fb955a3bbaf62c6bf3383ef1b12f4fd6de378695. Acceptance: free core usable, equal evidence parity, entitlement isolation, no billing or paid calls, downgrade preserves records. Pricing and paid operation not authorized. GA-07A/B implementation continues first.

### GA-07A–C isolated implementation checkpoint
GA-07A quota plan af09d79 / ed7da54; GA-07B shared identity b4c204a / 59ff662; GA-07C free-only feature eligibility a057bca5dfccb0031ed9add122331bc56b23b114 / 9f02d1f843f4201c27e9e772f3d5ed08ccec800a. Source and synthetic tests registered; execution, atomic reservation, cache integration and server authorization pending. Eligibility is not quota approval; paid features disabled. Next integrate pure eligibility and quota planning, distinguish local no-network features from network requests. No production or billing changes; PDFs pending.

### GA-09 — owner-only survivability
Priority before commercialization; depends on GA-02/03/07. Acceptance: zero external users/revenue, no paid calls, core local calculation with verified data, export/recovery, explicit stale/unavailable state. Design requirement only; tests pending. GA-07D remains next implementation.

## GA-07G13 — 2026-12-26 verified CI checkpoint
Owner 박정호; AI assistant 이음. Commit 2c00f0e3fb38df31937fdb7f64c520102cfffe40: Actions 51940260181 and 51940260038 both completed/success; job steps confirm eight new test files and existing V16/V17 regression, isolated bundle and synthetic browser smoke succeeded. Individual test log counts not independently inspected. Free shadow adapter remains research-only; successful normal-data parity, live data/device checks, production integration, rollback readiness and cumulative PDF updates pending. Prioritize safe first usable release for owner feedback over optional features. No production changes or paid service activation.


## 2026-12-26 — Owner-approved personal-first priority
Complete, verify and release the owner's free personal investment decision tool first. Preserve existing entitlement and rights modules and design clean interfaces for future commercialization. Defer membership, billing, commercial distribution and premium implementation until personal stabilization and separate approval. Personal-use licensing, security, no additional cost and cumulative documentation remain mandatory. Next: GA-07G29 owner analysis rights integration tests, then actual permitted data and owner trial; do not activate unverified rights.


### S15.1 — Approved IEUM INVEST responsive branding (2026-12-26)
Owner 박정호; AI assistant 이음. Approved white-background red-up-arrow SVG SHA-256 dfab7d572704445ce3778719a99bcda6f845b91e4af92b40c377aa98fa345e62. Web dashboard and isolated read-only preview use the same SVG with responsive dimensions; manifest retains its existing app identity and adds 192/512 PNGs rendered from the approved SVG. Asset packaging includes the logo, manifest and PNGs without changing schedules or the pinned production preview. Dependency: S15. Acceptance: source and packaged logo match, favicon and home-screen asset links resolve, desktop/mobile header fits, no regression; developer candidate only, CI, real-device viewing, Android collector/monitor, trademark clearance, production release and cumulative PDF integration pending. No user data, provider rights, payments, or order changes. Return to GA-07G32 owner permitted-data verification after branding check.
