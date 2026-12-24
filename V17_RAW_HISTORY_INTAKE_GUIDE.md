# V17 v0.20 — Read-only saved raw history intake

Scope is the active instrument registry, not a hard-coded list. KR equity/ETF venues and US stocks/ETFs, including newly registered instruments, can be selected; explicitly excluded instruments remain excluded. No provider request, credential handling, live order, ledger write, or collector change occurs.

## Input
Each JSON document is a saved native response wrapped as `schema: "v17-raw-provider-response"`, `provider: "KRX" | "ALPACA"`, `priceBasis: "raw"`, `retrievedAt` (Unix milliseconds), `source` (HTTPS endpoint without query or credentials), and `payload` (unchanged native response).
- KRX: `venue` = KRX-ETF, KOSPI, KOSDAQ; `date` = YYYYMMDD; `codes` = registered symbols; native payload contains OutBlock_1. Host data-dbg.krx.co.kr or openapi.krx.co.kr; respective endpoint suffix etp/etf_bydd_trd, sto/stk_bydd_trd, sto/ksq_bydd_trd.
- Alpaca: `symbol` = one registered US symbol; `feed: "sip"`, `adjustment: "raw"`, `timeframe: "1Day"`, `from` and `to` as YYYYMMDD. Endpoint https://data.alpaca.markets/v2/stocks/<symbol>/bars. Native payload contains symbol, bars and next_page_token; paginated/incomplete responses with a non-null token are refused. Missing sessions are not inferred to be complete.
- Max 100 files, 4 MiB each, 16 MiB combined, 2,500 bars per instrument. Do not include API keys or secrets.

## Review
Open long-term accumulation, historical comparison details, and saved raw OHLC review. Import files, select a registered instrument, inspect coverage, and copy its draft. The import is session-only; invalid/conflicting inputs do not replace existing imported data. KR cache and saved raw OHLC may be combined only if overlapping prices agree; split-adjusted US cache cannot be mixed with raw data.
The draft remains unverified. Verify authoritative sources, complete market sessions, splits, distributions, risk inputs and relevant FX independently before importing it as a reviewed historical dataset. Select the audit-only action to diagnose the first unavailable/invalid gate without simulation. Audit readiness is not a buy signal, not confirmation of live provider authenticity, and not an order.
Actual provider response files and account entitlements/limits must be confirmed before any further retrieval. No actual provider data was obtained in this development stage; regression fixtures are synthetic.
