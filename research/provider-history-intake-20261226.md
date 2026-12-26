# 11-4B2 — provider intake and unresolved access (2026-12-26 KST)

Owner: 박정호. Research only. No API keys, raw data rows, credentials, account data or new subscriptions are stored here.

## Current evidence
- Development snapshot dad49381a7ed6dbd66630ebb61184af1fc6b691c and main: data/krx-history.json blob 6fc3f34d21b7b109f30f2eaa64ec22e6e1cb31a8, six arrays (reit, robot, space, sofr, tr, sol), all empty. This is Git only; does not imply the private Worker storage is empty. us-quotes.json not present at checked refs; existing scripts/update-us.js obtains 40 completed bars per fund from unofficial Yahoo/Stooq/retained publication, not an authorized Alpaca raw/split pair. No operating provider access or current private data was inspected.
- Alpaca [market plans](https://docs.alpaca.markets/us/v1.1/docs/about-market-data-api): Basic advertised free, 200 historical API calls/minute; historical newest 15-minute restriction. [FAQ](https://docs.alpaca.markets/us/docs/market-data-faq): historical SIP example, delayed conditions apply. [Historical stocks](https://docs.alpaca.markets/us/docs/historical-stock-data-1) also states IEX only without subscription. Do not infer account-specific historical SIP access or rights from these descriptions; actual authorized response and approved use are required.
- [Alpaca v2 single symbol](https://docs.alpaca.markets/us/reference/stockbarsingle-1): explicit raw/split, asof mapping, next_page_token. v3 is distinct and not substituted. Matching asof refers to symbol identity, not a revision lock. The intake checks provider daily labels (US ET midnight), not proof of regular-session-only bars; source coverage, corrections, corporate actions and independent evidence remain unresolved.
- [KRX ETF daily](https://openapi.krx.co.kr/contents/OPP/USES/service/OPPUSES003_S2.cmd?BO_ID=nrEpCLaZpoLCTzPUMxuF): dated symbol and trade OHLCV fields, NAV separate, authorization header needed; document does not establish adjusted history or actual entitlement. Only ETF endpoint implemented in intake; KOSPI/KOSDAQ stock endpoints remain separate future work.
- No actual authorized response obtained in this work; paid conversion, keys or live private DB not accessed. Source documentation/public display is not a grant of data rights.

## Offline intake contract
reviewProviderHistory() accepts canonical identity, listing date, asOf, sorted expected dates (max 252, no synthetic fill), caller attestations of dates/identity and current free-only private-use entitlement, nonsecret evidence IDs, batch ID. US request envelope contains same explicit SIP, v2 single symbol, 1Day, asof and batch ID with distinct raw/split artifact IDs; actual page response symbols, timestamps, bars and next token chain must match, end at null and stay within 10 pages per series. This conservative SIP-only rule does not claim Basic eligibility. Missing paired dates are explicit, changed OHLCV dates are reported without adjusting or merging. For KRX ETF, selected response rows require exact ISU_CD, BAS_DD, integer trade OHLCV field strings; NAV ignored; adjustment unspecified. Stock endpoint and historical adjustments are not implemented. Rows outside the declared dates, duplicate or impossible values fail closed. All output is UNAVAILABLE or INTAKE_ONLY with verified=false, analysisReady=false, execute=false. Attestations are caller assertions; revision, entitlement and session authentication are always false. A batch ID cannot freeze provider revisions. No credentials, raw rows or tokens returned in result.

## Required real proof before advancing
1. In owner's existing authorized provider console, check account/approved use and free tier; confirm whether historical SIP is actually enabled and what storage/use restrictions apply; do not upgrade. KRX check existing ETF API approval and private-use scope.
2. From authorized environment, export a small completed same-symbol/date pair of actual US raw/split v2 responses and actual KRX dated ETF rows with nonsecret metadata; redact auth headers, account identifiers, URLs containing secrets. Use private storage, not public Git. If no authorized free access, stop and choose existing authorized source with equivalent provenance; no guessed data.
3. Confirm exact provider instrument identity, session coverage, independent calendar, asof, corporate actions/adjustment factor, revision consistency and quota. Then extend to 252 valid historical sessions where listing age allows; return explicit missing/short count.
4. No live orders or production changes. Real data verification remains BLOCKED until these artifacts/access are supplied. Do not create additional synthetic-only checkpoints as a substitute for real evidence.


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
