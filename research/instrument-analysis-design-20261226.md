# IEUM INVEST — Instrument analysis design (draft)
Owner: 박정호 (Park Jungho). AI assistant: 이음.
Independent design work; no runtime change or validated investment recommendation.

## Layer contract
1. Identity, listing venue, session, adjustment basis, freshness and sufficient history gate. Unknown evidence => unavailable, not technical WAIT.
2. Common technical metrics: SMA(n)=sum of last n verified closes/n; MA200 requires 200 observations; slope comparison requires additional observations. Drawdown=C/max historical close in declared window-1. Volume ratio=current volume/mean preceding 20 sessions, unavailable if denominator zero. No fabricated values.
3. Product-specific evidence: dividend growth (SCHD: distribution growth and constituent quality); broad index (SPYM: tracking and market trend); covered call (JEPQ: underlying trend, distributions, NAV); mortgage REIT (AGNC: rates, book value, leverage); concentrated options income (CONY: underlying volatility, NAV erosion); equity REIT (debt, occupancy, distribution coverage); ordinary equity (revenue, margins, valuation); growth/theme (concentration, growth, valuation); special products including SPCX require confirmed identity before category assignment. Missing fundamentals remain explicitly unknown, not fabricated or used to erase valid technical direction.
4. Technical BUY/WAIT/STOP is separate from product risk and account eligibility. STOP means no additional purchase, never automatic sell. CONY account purchase pause remains; KR linked purchases and caps remain. No automatic order.
5. Candidate thresholds and weights require out-of-sample testing, transaction costs, corporate actions and failure examples. No threshold promoted in this draft.
6. Output contract: identity, as-of session, source, price basis, technical status and metric evidence, product evidence and limitations, account restrictions, final review-only eligibility. BUY blue #2563EB; WAIT green #16A34A; STOP red #E53935; unavailable neutral with text.

## Acceptance cases (planned, not executed)
- 199 closes => MA200 unavailable; 200 => MA200 computable but prior slope may be unavailable.
- Unknown SPCX identity => unavailable; do not infer issuer.
- CONY with sufficient verified technical evidence => technical direction still displayed; account pause separately blocks additional purchase.
- Stale or mixed adjustment history => unavailable with reason.
- Missing fundamental evidence => unknown product evidence; technical direction remains independently evaluated.
- Zero volume denominator => unavailable volume ratio, not infinity.
- No change to production, DB, schedule, credentials, real holdings, orders or cost.
