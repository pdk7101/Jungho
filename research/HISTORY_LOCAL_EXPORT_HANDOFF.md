# IEUM INVEST — local price export handoff
Owner: 박정호; AI assistance: 이음. Research branch only; no live collection.

## First choice: reuse an existing price-only export
The 2026-12-28 audit recorded a private JSON export (600 KR bars; SHA-256
11274eb242ff2ae929cc827ae2f2d350cc5880f6f2ed563da24a5231ef804a5a).
If the owner still has that price-only JSON, keep it private. Do not upload a
full database, SQL dump, account balances/holdings, credentials, browser
connection wrapper or raw provider response to public GitHub.

## Existing CLOSED local SQLite backup only
If a trusted closed local SQLite backup exists, use the following offline
command in a checkout of the research branch (Node 24). Set symbols and
trade-date range to the desired scope. Replace the paths and UTC timestamp
with the actual independently known backup capture time; never infer it from
the current extraction time. The private output directory must be new and
outside the Git worktree. This command never accesses a network or runs SQL
dumps. A .sql dump is NOT a SQLite database; do not pass it to this tool.

```powershell
node scripts/export-v17-local-price-archive.mjs --input "C:\Private\existing-backup.sqlite" --out "C:\Private\IEUM-price-export-new" --market KR --mode historical --symbols 003280 --from 20251001 --to 20261224 --captured-at "REPLACE_WITH_ACTUAL_UTC_TIMESTAMP"
```

US: select market US and requested tickers. Scope must contain the full latest
40-bar snapshot (if present); raw/split source label retained, no fabricated
older bars or FX. The script creates prices.json and manifest.draft.json.
Only fixed scoped price columns/fields are extracted. The draft is NOT
authenticated provenance, independent scope review, retention rights,
adjustment/vintage evidence or backtest authorization. The inventory module
rejects an unreviewed draft. Review the original source, scope and capture
time independently before considering any further analysis. Never relabel
synthetic artifacts as actual. Never clear a live backup's rollback/WAL files
to make it pass the closed-backup check.

## If no local archive is available
Owner may provide the price-only file already exported previously.
A fresh D1 read-only export via history-inventory.sql is a separate action:
verify actual free usage/permissions and obtain approval first. No live
query, key change, deployment or storage write is authorized by this handoff.
Production lock and PDF hold remain.
