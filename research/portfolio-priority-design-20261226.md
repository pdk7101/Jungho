# IEUM INVEST — GA-05 portfolio priority design
Owner: 박정호 (Park Jungho). AI assistant: 이음.
Depends on GA-01/02/03, horizon-decision-rules and accumulation-budget-design. Research hypothesis only; no runtime promotion.

## Inputs and gates
User-configured target weights, caps, budget envelopes, horizon, settled cash, positions, valuation session, FX and fees. No owner-specific defaults. No holdings required for general analysis; personalized allocation unavailable until necessary settings and valuations are supplied. Validate finite nonnegative amounts, unique verified instrument IDs, weights sum <=1 with remainder cash, consistent currency/time basis. Do not silently normalize invalid targets. Technical STOP/UNAVAILABLE, account pause, cap, stale valuation or missing FX block additional purchase candidate. WAIT base only if explicitly validated policy allows. No sell or order.

## Candidate priority
Let V be marked portfolio value including eligible cash (not double-counting new contribution), v_i current marked position, w_i target weight, c_i authorized position cap in base currency. gap_i=max(0,min(w_i*V,c_i)-v_i). For V>0, priority_i=gap_i/V; V=0 => unavailable until positive funded valuation. Rank eligible candidates descending gap ratio, tie by stable instrument ID. No arbitrary return prediction or risk score. Risk/product evidence separate; unknown required risk constraint blocks account eligibility. Overweight => no gap, never automatic sell. Allocate sequentially within remaining envelope and cash, recompute remaining gap after each hypothetical allocation; whole-share q=floor(min(gap_i,remaining envelope,spendable cash)/estimated all-in unit cost). Zero q => defer and consider next candidate. Fractional only supported broker route. KR linked group checked jointly and CONY pause preserved only for configured owner account. No reserve leakage, duplicate allocation or overspending. Private computation local/isolated, no paid AI/API calls.

## Example (fictional)
V=1,000,000 KRW including 200,000 cash; A target .5 current 350,000 => gap 150,000; B target .3 current 450,000 => gap 0; cash target .2. If A eligible and unit all-in 60,000, available envelope 100,000 => q=1, remaining envelope 40,000, residual gap 90,000. This is an illustrative sizing calculation, not a recommendation; cash target is a target, not a hard reserve unless configured. Recompute after actual fill; no orders generated.

## Planned acceptance (not executed)
Zero portfolio; no targets; sum>1; negative/NaN; duplicate identity; cash double count; overweight; equal gaps stable tie; missing FX; stale quote; STOP/UNAVAILABLE; paused account; insufficient one share; fees; linked group; reserve isolation; concurrent reservation; partial fill; no order effects. Compare target drift, cash drag, concentration, costs and missed upside versus periodic accumulation. No production, DB, credentials, schedules or paid service changes. PDF integration pending.
