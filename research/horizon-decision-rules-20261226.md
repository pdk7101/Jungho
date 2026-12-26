# IEUM INVEST — GA-04 horizon decision rules
Owner: 박정호 (Park Jungho). AI assistant: 이음.
Depends on horizon-data-contract-20261226.md (fe2c166), technical-decision-hypotheses-20261226.md, GA-02/03. Unvalidated hypotheses, not investment advice or runtime rules.

## Deterministic candidate rules
For each profile, require verified identity, completed expected session, coherent price basis and all required metrics defined by horizon-data-contract. If missing => UNAVAILABLE with reason, not WAIT. Use completed close C and five-session relative slope S(n)=MA(n,t)/MA(n,t-5)-1. Short: BUY if C>=MA10 and MA5>=MA10 and MA10>=MA20 and S20>0; STOP if C<MA20 and MA5<MA10 and S20<0; otherwise WAIT. Required short RSI14 and volume ratio20 are evidence only in this candidate. Medium: BUY if C>=MA20 and MA20>=MA60 and S60>0; STOP if C<MA60 and MA20<MA60 and S60<0; otherwise WAIT. Drawdown60 evidence only. Long: retain prior BUY if C>=MA60 and MA20>=MA60 and MA60>=MA200 and S200>0; STOP if C<MA200 and MA20<MA60 and S200<0; otherwise WAIT. Income uses long technical direction plus separately labeled product evidence, including distribution coverage, NAV or book value where relevant. No fabricated fundamentals. Zero slope => WAIT; equality boundaries as specified. No cross-horizon fallback.

## Exit review, not order
Separate from technical STOP (no additional buy). If user has a position and explicitly configured target return, maximum loss or review date, compute return on declared cost basis including known fees, currency and distributions; missing inputs => unavailable. At return>=target or return<=negative loss threshold or review date reached, flag REVIEW with reason(s), never execute. No default target/loss percentage imposed. Product deterioration flags separate; no automatic liquidation. User can compare HOLD/REVIEW/UNAVAILABLE; no position => NOT_APPLICABLE. Preserve existing account restrictions.

## Free explanation
Return rule version, horizon, session, source, adjustment basis, metrics, each predicate and reason code. Generate Korean text from deterministic templates without paid AI. Shared metric cache per prior contract, private exit/account review local or isolated. No new network calls required for pure rules. Do not claim current quota capacity.

## Planned tests (not executed)
Short BUY and STOP; medium BUY and STOP; long baseline parity; same symbol different horizon; zero slope; exact equality; 24/25,64/65,204/205 session boundaries; missing required volume ratio; stale data; income missing fundamentals; CONY technical BUY with account pause; no position; target equality; loss equality; missing FX/cost; review date; no order side effects. Backtest cash-inclusive total returns, costs, drawdown, turnover and missed upside against periodic accumulation; no lookahead. No production changes. PDF integration pending.
