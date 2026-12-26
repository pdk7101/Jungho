# 11-4B2 — Korean provider transition design (draft)
Owner/author: 박정호 (Park Jungho). AI assistant: 이음.
2026-12-26 KST. Baseline: PROJECT_HANDOFF.md v0.38 checkpoint, b220a0e99625ffe7a13e943957326f39f5da807e.
## Scope
Preserve existing KRX and mobile collectors; no production, main, DB, schedules, credentials, paid plan or orders. Prior sample 27/27 is not full history verification.
## Separate routes
- Historical stock: https://www.data.go.kr/data/15094808/openapi.do
- Historical ETF: https://www.data.go.kr/data/15094806/openapi.do
- Latest confirmed close: independent route, existing mobile collector candidate only; verify actual session/date, instrument identity, regular-session close, source rights and availability before pre-open deadline.
Historical APIs are documented in prior handoff as next business day after 13:00 KST; never treat as pre-open source. Do not scale legacy KRX pending termination.
## Acceptance sequence
1. Confirm existing free approvals separately; never request keys in chat. Use private secret bindings only after authorization.
2. Confirm official schemas, pagination, quotas and retention/use rights; no guessed fields.
3. Probe one eligible date and one instrument per endpoint; hard cap one request per endpoint, no retries; stop on HTTP errors, provider result errors, unexpected pagination or invalid records. Keep counts/digests only.
4. Verify listing-aware expected dates, exact symbol, currency, OHLCV and adjustment basis. Missing or conflicting data stays unverified; do not substitute NAV for trade close.
5. Expand only within verified quota and rights, independently confirm pre-open route. No runtime verified flag until all gates pass.
6. Regression, storyboard/handoff and both cumulative PDFs before operational approval.
## Status
Design draft only. No API requests, new approvals, tests or deployment. Existing v0.38 PDFs remain unchanged pending verified implementation.