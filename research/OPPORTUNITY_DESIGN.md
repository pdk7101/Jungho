# IEUM INVEST — opportunity purchase research
Owner: 박정호; AI assistance: 이음.
Research only. No live orders or production changes. No approved numerical thresholds.
## Decision contract
Existing confirmed BUY is mandatory; STOP/WAIT always veto. Independently verified completed-session evidence, expected market date, FX for US, corporate-action-adjusted history, and approved policy version required. Missing evidence => zero opportunity amount. A falling price alone is insufficient.
Separate broad index, dividend equity, covered-call, mortgage REIT, equity REIT, thematic equity and cash/bond profiles. AGNC is mortgage REIT, not equity ETF. Do not infer suitability from yield. Require independently verified fundamental risk gates appropriate to profile; unavailable data blocks opportunity allocation. Do not treat a research signal as verified live evidence.
Candidate triggers for offline comparison: pullback from trailing peak with recovery confirmation, price below verified moving average with trend recovery, valuation discount where reliable NAV/BVPS is available. Thresholds, windows and risk caps configurable, no defaults. For leveraged/high-risk products require explicit eligibility, otherwise zero.
## Budget and repeat protection
Use remaining opportunity pool from allocation module. Per-symbol weight caps and explicit per-event fraction of remaining cap, floor to integer KRW. No redistribution by default. A confirmed signal event keyed by market/symbol/session/policy version cannot be counted twice; actual fills and pending commitments reconciled before subsequent proposal. No persistent state in pure calculation module. Missing reconciliation blocks new proposals. Base and opportunity combined must remain within actual remaining monthly budget. Unused cash remains cash; no automatic carryover. No share quantity recommendation or order.
## Backtest
Compare base-only vs mixed policies with identical cash contributions, execution next eligible session, costs, FX, distributions, splits, delistings, and cash balances. Use chronological training/validation/holdout; no future data or selection on holdout. Evaluate drawdown, ending wealth, cash drag, missed opportunities, turnover. Missing verified history means insufficient evidence. No thresholds approved by this document.
## Handoff
Implement isolated opportunity evidence validator and tests only after defining explicit policy schema. Keep current allocation opportunity output zero until approval and validation. Preserve existing signal engines and production baseline.
