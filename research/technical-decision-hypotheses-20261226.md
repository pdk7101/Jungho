# IEUM INVEST — technical decision hypotheses (unvalidated)
Owner: 박정호 (Park Jungho). AI assistant: 이음.
Depends on instrument-analysis-design-20261226.md (d5e999a). Research only; no runtime promotion.

## Metrics
SMA(n,t)=sum(C[t-i],i=0..n-1)/n for n=20,60,200. C must have consistent verified adjustment basis. Slope(n,5)=SMA(n,t)/SMA(n,t-5)-1; MA200 slope requires 205 sessions. RSI14 Wilder: initial mean gains/losses over 14 changes, then (13*previous+current)/14; RSI=100-100/(1+gain/loss); both zero =>50, loss zero and gain positive=>100. Volume ratio=V[t]/mean(V[t-20..t-1]); zero denominator => unavailable. Drawdown252=C[t]/max(C[t-251..t])-1; require 252 sessions. No fill-forward or mixed basis.

## Candidate technical baseline (hypothesis only)
Required inputs: identity, completed current session, coherent adjustment basis, MA20/60/200 and MA200 slope. Missing required input => UNAVAILABLE, not WAIT. RSI, volume and drawdown reported separately; missing optional metric explicitly labeled. BUY candidate when C>=MA60, MA20>=MA60, MA60>=MA200 and slope200>0. STOP candidate when C<MA200 and slope200<0 and MA20<MA60. Otherwise WAIT. Equality is explicit; no sell or order. Candidate thresholds are not validated or adopted. Compare against unconditional periodic accumulation and pullback-aware accumulation, including opportunity cost of pauses. Product-specific alternatives remain research hypotheses; no universal deployment.

## Account separation
Technical status independent of product risk and account policy. CONY pause, KR linked purchases, caps and schedules retained. Unknown SPCX identity blocks technical evaluation. Account eligibility never authorizes automatic execution. BUY blue #2563EB, WAIT green #16A34A, STOP red #E53935, UNAVAILABLE neutral with visible reason.

## Planned acceptance cases (not executed)
1. 204 valid sessions => unavailable slope; 205 => computable.
2. C=MA60 and MA20=MA60 and MA60=MA200 with positive slope => candidate BUY.
3. C=MA200 with negative slope => not STOP under strict inequality.
4. C<MA200, slope negative, MA20<MA60 => candidate STOP.
5. Zero slope => WAIT unless unavailable.
6. Flat RSI series =>50; rising only=>100; falling only=>0.
7. Zero previous volume mean => unavailable ratio, no infinity.
8. Mixed price adjustment or stale close => unavailable.
9. CONY candidate BUY with account pause => technical BUY and blocked account eligibility.
10. Unknown SPCX identity => unavailable.

## Validation before adoption
Chronological train/validation/test split, no lookahead or survivorship bias, next-session execution assumption, costs/slippage/taxes and distributions documented; compare total return, drawdown, turnover, cash allocation, missed upside and false signals across product categories and market regimes. Preserve failed cases. No real-data results claimed. No production, credentials, schedules, holdings or paid service changes.
