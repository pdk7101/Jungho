# Korean corporate-action evidence checkpoint (2026-12-23 KST)
Research only; no personal balances, account receipts, provider response bodies or credentials. Production unchanged.

## Verified official disclosure samples (partial, not confirmed payments)
- 329200 / KR7329200000: KIND ETF distribution notice, 2026-11-26. Record date 2026-11-30, scheduled payment 2026-12-02. Source: https://kind.krx.co.kr/external/2026/11/26/000393/20261126001181/68659.htm
- 0167B0 / KR70167B0000: KIND ETF distribution notice, 2026-11-26. Record date 2026-11-30, scheduled payment 2026-12-01. Source: https://kind.krx.co.kr/external/2026/11/26/000601/20261126001606/68659.htm
Neither notice alone confirms actual payment, ex-date, all distributions in the 2026-11-23–2026-12-22 window, or absence of splits/capital events. No approval or return calculations. Do not infer ex-date from record date; confirm independently.

## Source paths
- Existing KRX ETF daily API provides price/volume/NAV and listing quantities, not a complete dividend/capital-event ledger: https://openapi.krx.co.kr/contents/OPP/USES/service/OPPUSES003_S2.cmd?BO_ID=nrEpCLaZpoLCTzPUMxuF
- FSC stock rights schedule service: https://www.data.go.kr/data/15059609/openapi.do ; listed as free with noncommercial terms and source attribution. Separate access and ETF coverage not verified; do not reuse KRX key, request new credentials or assume amount/ex-date/actual-payment completeness.
- Existing kr-dividends.js is a personal net receipts ledger; not per-share gross corporate-action data. Do not infer zero or access personal records for this research.
- KIND/issuer public disclosures and depository payment/rights information are potential manual evidence inputs. No unapproved scraping, new account, paid services, or API calls.
- Prior KRX actual OHLC coverage run 51299442818: 22 ETF sessions, 9 symbols; 2 individual stock samples. Not a backtest.
- New KR gate requires instrument-specific complete coverage for distributions and corporate actions, explicit ex-date and confirmed pay date, raw gross amount, matching records. Splits and other capital events remain blocked until normalization is validated. Source metadata is a reviewer attestation, not independent automated verification.
