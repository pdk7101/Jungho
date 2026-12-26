# IEUM INVEST — Horizon-specific evidence contract
Owner: 박정호 (Park Jungho). AI assistant: 이음.
GA-04 design refinement; depends on GA-02/03 and verified data. Draft, not runtime rules.

## Minimum observations by metric
SMA5/10/20/60/120/200 require exactly at least 5/10/20/60/120/200 consecutive expected completed sessions since listing. Five-session SMA slope needs n+5. Wilder RSI14 needs 15 closes for initialization; disclose initialization and warmup. Volume ratio20 requires 21 sessions. Drawdown60/252 needs 60/252 closes. No forward fill. Expected calendar, identity, price basis, freshness and coverage must be independently verified. Missing required metrics => unavailable for that horizon; optional missing metrics individually labeled.

## Candidate horizon profiles (not adopted)
Short close-based (1 week–2 months): SMA5/10/20, slope20, RSI14, volume ratio20; 25 closes minimum for this proposed profile. Not intraday trading. Medium (2–12 months): SMA20/60, slope60, drawdown60; 65 closes minimum. Long (1+ years): SMA20/60/200, slope200; 205 closes minimum; optional drawdown252 requires 252. Income: long technical profile plus separate distribution coverage, growth, NAV or issuer fundamentals as applicable; missing product evidence does not erase technical direction. User horizon configurable; thresholds and profile definitions require validation. Do not extrapolate short horizon result into long horizon. Sell review separate from STOP; no orders.

## Reuse contract
Shared calculation key: verified instrument ID + venue + completed session + price basis + data revision/hash + metric definition/version + calendar version. Cache only licensed non-private data. Profile result key adds horizon and rule version; account eligibility computed separately using private settings. Never share account data. Recompute only on changed key, bounded cache with eviction; no paid API, no duplicate fetch per user. On quota exhaustion preserve historical display with as-of date, mark current unavailable. No claim of verified capacity. Validate provider rights and quota before rollout.

## Planned acceptance (not executed)
24/25, 64/65, 204/205 observation boundaries; 251/252 drawdown; missing expected session; mixed price basis; new listing; stale session; corrected bar invalidates cache; rule version invalidates profile; two users reuse common metrics but not account policy; unknown income fundamentals; quota exhausted; no network calls from pure calculation; no order side effects. Existing long baseline unchanged. No production/DB/schedule/credential changes. PDF integration pending.
