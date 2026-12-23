# V17 private read-only live candidate inspection

This is an optional, independent inspection tool; it does not alter any Worker, D1 data, Android app, or trading rules. It is not a substitute for a verified independent KRX quote or evidence of the automatic scheduler.

## Authorization prerequisites (not configured by this change)
- Cloudflare account permissions for the existing candidate D1 database only. Use a scoped read-only token (verify actual resource-level permission in the Cloudflare dashboard); do not grant D1 Write, account admin, global API key, or access to investment-record databases. Official docs: https://developers.cloudflare.com/api/d1/methods/query/ and https://developers.cloudflare.com/workers/authorization/
- Store account ID, database ID and token only in a trusted local environment or an explicitly approved private automation environment. Never put them in repository code, an issue, public workflow logs, chat, or a terminal command containing the token itself. Revoke the token when no longer needed.
- Provide environment variables `V17_CF_ACCOUNT_ID`, `V17_CF_D1_ID`, and `V17_CF_D1_READ_TOKEN` through that trusted mechanism. No real values are included in this branch.

## Run
With Node 24, from a trusted machine with API network access:
`node scripts/inspect-v17-live-candidate.mjs YYYYMMDD`

This sends one parameterized SELECT to the official D1 query API, only for the specified date and only for row count/verification metadata. No price bars, portfolio records or upstream error details are printed. It does not automatically retry. Real observations must stay private. The local CLI cannot prove whether a stored row was first submitted manually or by the scheduler because the original V1 data model stores no authenticated upload-origin marker, and duplicates do not replace it.

A stored candidate is not an exchange-verified close. A missing row means only no stored row was returned for the requested date. A permission/network/schema error is not proof of missing data. All result states prohibit automatic promotion or signal use.

No live API calls have been made and no actual credentials were created. For AI-driven ongoing operation, establish a secure, private credential and execution channel first; do not add a live-token workflow to the public project. The current normal browser access problem is separate and unresolved.
