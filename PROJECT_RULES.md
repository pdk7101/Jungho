# IEUM INVEST — project development rules
Owner/author: 박정호 (Park Jungho). AI development assistant: 이음.
Date: 2026-12-26 KST. This supplements, and does not replace, PROJECT_HANDOFF.md, SUCCESS_BASELINES.md and V17_DEPLOYMENT_CHECKLIST.md.

## Mandatory pre-change review
- Read latest successful baseline and handoff. Inspect UI, API, synchronization, storage, data, decisions, deployment dependencies. Reuse working implementation; minimize isolated changes. Preserve existing tests and verified records.
- Separate synthetic, live-data, real-device and production verification; do not equate CI success with deployment. No main merge, production Worker, database, credentials, schedules, real holdings, automated order or additional cost without separately authorized scope.
- Maintain adaptive browser layout for phone (including foldable widths), tablet, laptop and desktop; key status visible without excessive scrolling. No temporary diagnostic menu in user UI.
- Assess simple vs complex work to reduce unnecessary usage; do not claim automatic model changes without capability.

## Owner's updated analysis requirements (2026-12-26)
- All registered instrument types receive technical BUY/WAIT/STOP review signals when sufficient verified evidence exists. Include CONY and SPCX (confirm actual symbol/instrument identity; do not infer issuer from a nickname). Risk level or the user's pre-existing automatic-buy pause must not suppress objective technical assessment. Unknown category/data must fail closed with a distinct reason; do not fabricate bars/indicators, silently assign a product type, or apply a private account policy to another account.
- Separate technical direction and supporting metrics from fundamental/product evidence, and separately show account/owner constraints, including CONY automatic purchase pause, KR linked purchases, caps, schedule and recovery review. Do not silently resume or execute an order; final decisions are the user's. STOP means no additional purchase, not sell; existing review-only sell context must remain distinct.
- Types: index tracking, growth/theme tracking, dividend/income tracking, dividend growth, covered-call/options income, concentrated/high-risk option income, equity REIT, mortgage REIT, ordinary stocks, special/high-volatility products and other verified categories as needed. Technical strategy parameters require data and validation; none of the proposed weights are a validated recommendation. Long indicators need enough verified history (e.g. 200 sessions for MA200, extra history for comparisons); retain exact session and price adjustment basis.
- The shared signal color contract is BUY blue #2563EB, WAIT green #16A34A, STOP red #E53935. Visible text required, not color alone; check contrast on light/dark themes. Apply to signals only, never change profit/loss or unrelated chart semantics. This is required for dashboard/cards/graphs and both cumulative PDFs; prior screenshots may document old versions.
- Distinguish technical WAIT from unavailable evidence, and do not show provisional/stale data as current. Explain metric values, formulas, thresholds, decisions, date and evidence limitations.

## Two cumulative PDFs
Update technical manual and educational textbook together after each stage, preserve existing completed material, integrate new chapters in logical order (requirements/design/implementation/verification/deployment), not appended standalone leaflets. Include user credit; white chart background, large legible Korean, labeled axes/units, clear legends/arrows. For every instrument category explain rationale for technical indicators, calculation formulas/thresholds/decision sequence, real verified examples (source/date/adjusted basis), backtest and failures/limitations. Explicitly distinguish synthetic fixtures from real data and proposed vs implemented criteria; do not imply investment performance. Render and verify complete PDFs.

## Master storyboard requirement
Read PROJECT_STORYBOARD.md at every continuation. Register every new owner requirement with stable ID, dependencies, acceptance criteria, status and completion evidence. Reconcile prior handoffs and cumulative PDFs; never silently omit an unfinished requirement. Update storyboard after each verified stage and preserve it across chats and devices. Reflect roadmap and evidence in both cumulative PDFs.

## General audience and zero-cost automatic decisions (owner requirement, 2026-12-26)
- Target beginners and general investors across short, medium, long and income horizons. Owner examples and account policies are configurable individual fixtures, not global defaults. Preserve existing owner configuration.
- Automatic decision support is mandatory: deterministic technical analysis, explainable BUY/WAIT/STOP, separate sell review, candidate discovery, risk and budget review. No automatic orders or paid AI API. Missing evidence is unavailable, not WAIT. Start with verified close-based analysis; intraday and fundamentals only where free licensed data permits.
- Before every feature verify official free quotas, rights, capacity and safety margin; no automatic paid upgrade. Reuse licensed common data, isolate private account data, deduplicate by instrument/session/rule version, prefer local calculation. Optimize, narrow or defer when limits are unknown or exceeded. No claim of unlimited users.
- Explain decisions in beginner-friendly Korean with optional technical details. Compare investment horizons without forcing a strategy. All thresholds remain hypotheses until validated.

## Future service tiers (2026-12-26)
Plan extensible free/paid entitlements while current zero additional cost remains mandatory. Free core automatic decisions and explanations remain useful; tier differences may concern licensed scope, throughput, freshness and advanced features, not deliberate degradation of identical evidence. No billing, paid activation, price commitment or automatic upgrade without separate approval.

## Service mode switch
Owner requires SERVICE_MODE=0 free-only (current default), 1 future mixed free/paid. Separate server-verified user entitlement from mode; mixed-mode simulation cannot activate paid features, billing or costs. Invalid mode fails closed. Future environment policy design may proceed independently when authorized; no unattended execution assumed. Scaffold 8d516c3deb41d50416cc8a63114a27d60cee8c26.

## Owner-only survivability
Even with zero external users or revenue, owner must be able to use core investment analysis within verified free resources. Do not require commercial subscription or revenue for owner core. Prefer local computation, licensed cached data, export/recovery and existing mobile collection. No bypass of provider rights or quotas. One-time download sale, subscription and free distribution are future business candidates only.


### GA-07G26 — Legal and licensing gate (owner requirement, 2026-12-26)
Personal use first; future commercialization is a separate approval gate. For every provider record applicable terms, account/feed scope, collection, retention, derived analysis, display, redistribution and commercial permissions separately, with dated evidence and review status. Unknown permissions remain disabled. No bypass, paid activation or public data redistribution. Before commercial release review Korean financial-services, privacy and consumer obligations with qualified counsel. Alpaca general terms and 2026 customer agreement restrict commercial exploitation and redistribution; account-specific storage and feed permissions remain unconfirmed. Sources: https://files.alpaca.markets/disclosures/library/TermsAndConditions.pdf and https://files.alpaca.markets/disclosures/library/AcctAppMarginAndCustAgmt.pdf . No runtime permission granted by this record.


## 2026-12-26 — Owner-approved personal-first priority
Complete, verify and release the owner's free personal investment decision tool first. Preserve existing entitlement and rights modules and design clean interfaces for future commercialization. Defer membership, billing, commercial distribution and premium implementation until personal stabilization and separate approval. Personal-use licensing, security, no additional cost and cumulative documentation remain mandatory. Next: GA-07G29 owner analysis rights integration tests, then actual permitted data and owner trial; do not activate unverified rights.


## 2026-12-26 — ChatGPT usage economy (owner reconfirmed)
Prioritize actual personal-use implementation and verified release readiness while usage is available; reuse proven code, narrow edits, batch related checks and avoid redundant tool calls or repeated full analyses. Do not skip safety, licensing, regression or cumulative documentation. Keep explanations focused. If usage becomes unavailable, preserve the current checkpoint and continue design/analysis when feasible; do not claim the remaining allowance, automatic model changes or unattended continuation unless actually observable.


## 2026-12-26 — Consistent current project branding in cumulative documents
Use IEUM INVEST on every cover, running header/footer and current project identity line, including imported historical pages. Preserve historical version numbers, dates, source references, repository and endpoint identifiers; explicitly mark former project names as historical when needed. Audit all pages for obsolete running brand labels and verify the actual rendered pages after every cumulative update. Credit 박정호 first and AI assistant 이음 separately.


## SYNC-REG-01C — five-browser acceptance requirement (2026-12-27)
Owner 박정호 approved Chrome, Microsoft Edge, Firefox, Safari and Samsung Internet support. Prioritize Edge and Chrome on Windows, Chrome and Samsung Internet on Android, Safari on Apple devices, Firefox on supported platforms. Priority is an engineering decision, not a verified market-share ranking. Reuse Chromium engine tests but separately verify actual browser privacy/storage settings, first-use consent, reload, full restart, session restoration, update, disconnect, denied storage, cross-tab conflicts, record preservation and responsive UI. Chromium/Firefox/WebKit automation is engine-level evidence only; actual Edge, Chrome, Firefox, Safari and Samsung Internet device acceptance remains separate. CI #911 (52059243468) completed successfully; dedicated policy/runtime tests wired into existing sync suite by 2d2e02951a99a66cc987867d6e5745ca7f104b97; dedicated browser harness not yet executed. No production changes. Cumulative PDFs pending.

## 2026-12-27 — Chapter progression and verification economy
Owner requires moving to the next development stage after successful verification. Do not repeat unchanged successful browser or function tests unless a relevant change or defect warrants it. Automated browser phase closed (52063919278); actual device acceptance deferred to final deployment. Continue chapter-level implementation and verification; interrupt only for material owner decisions. Preserve cumulative PDFs and report missing evidence honestly.


## 2026-12-27 KST — superseding owner reporting and release rules
- Maintain cumulative dated development results (KST), linked to stable storyboard IDs: requirements, implementation, verification evidence, deployment URL/revision, owner acceptance, blockers and next steps. Never count investigation or repeated tests as new implementation.
- Reconcile latest Dec 26–27 evidence against all storyboard items before new feature development. Distinguish design, implementation, synthetic verification, actual evidence, deployment and owner acceptance. Preserve earlier successful evidence; no redundant tests unless affected by change or defect.
- Release each independently completed unit or small dependency group through the existing approved deployment route, verify the actual served program and owner acceptance before continuing; retain separate production authorization and safety gates. Do not accumulate unreviewed releases or create unnecessary test environments.
- This supersedes the earlier per-stage PDF cadence: update both cumulative PDFs only when the current development unit is fully completed and verified; maintain lightweight daily records meanwhile. Preserve all other document quality requirements.
