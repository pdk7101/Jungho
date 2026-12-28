# IEUM INVEST — allocation backtest
Owner: 박정호; AI assistance: 이음.
Research only. Baseline integrated tests passed run 52260031657. No production changes.
Reuse existing history-readiness.mjs inventory gate (252 verified sessions); it validates dates only, not price quality. Do not change collectors or invent history.
## Input and execution
Explicit monthly contribution schedule (variable including zero), initial cash, per-symbol weights, approved or synthetic policy candidates, market calendars, timestamped raw execution prices, split events, dividend cash events, verified historical FX, fees/spread assumptions, source/provenance. Distinguish raw execution price from adjusted analytical series; never double-count distributions or splits. Require point-in-time eligibility and delisting treatment; missing required inputs => INSUFFICIENT_EVIDENCE. Never expose private records or credentials.
Compare 100:0,90:10,80:20,70:30,60:40 as research hypotheses only. Same contribution schedule, universe, execution rules and costs. Signal calculated after verified close using only information available then; simulated execution at next eligible session with verified price/FX, never same close. Cash and positions ledger; fractional or whole shares according to explicit broker model. Pending orders reserve cash, no borrowing, no negative balances, no automatic carryover of opportunity budget (cash itself remains in ledger). Record rejected orders and unspent cash.
## Evaluation
Report total contributions, ending cash and holdings value, ending wealth, net gain, time-weighted return (external contributions excluded), maximum drawdown on flow-adjusted index, turnover, costs, cash drag and missed eligible sessions. Money-weighted return optional with explicit failure handling. Use chronological training/validation/untouched holdout; minimum sample sizes and thresholds declared before evaluation. Stress rising, falling, sideways and FX shocks; do not optimize on holdout. No claim of superior strategy without evidence.
## Implementation handoff
1. Pure replay ledger and synthetic tests for cash conservation, changing contributions, next-session execution, fees, FX, split/dividend treatment and missing data.
2. Point-in-time signal adapter and verified history gate; no existing production module changes.
3. Compare policies on verified data only, report source and coverage; missing data remains explicit.
4. Review results with owner before choosing any live policy. No live order or production deployment.
