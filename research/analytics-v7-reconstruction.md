# IEUM INVEST — v7 source reconciliation checkpoint
Owner: 박정호; AI assistance: 이음.

Actual source not yet exported from live Cloudflare. Connector reauthentication required; diagnostic flag restoration remains unconfirmed. No live query repeated, no deployment.
Reference: owner-provided IEUM-INVEST-Analytics-v5(1).txt, SHA-256 5dc2e476b57018ef085903aca9e56df6b5dd177bc21ac5f74fea57b4f656f062 (54,173 bytes).
Reproduce a **candidate only** by two single replacements:
- In accountAnalytics signature, replace `now=0,fetcher=fetch` with `now=0,fetcher=(url,options)=>globalThis.fetch(url,options)`.
- In accountAnalytics GraphQL fetch only, replace `redirect:'error'` with `redirect:'manual'`. Leave other fetch calls unchanged.
Result: 54,213 bytes, SHA-256 2e512c5c71f964b3bb3e412b244cf54cdb77a72126f41f63af06641bd2ac360a. Node syntax check passed; not proof of exact deployed bytes.
The owner file has OPTIONS before flag/auth, API_FETCH_FAILED code, and invokes accountAnalytics directly. GitHub candidate instead has readAccountUsage wrapper/ownerResponse and a different routing contract. Do not deploy wholesale, and do not replace the working production baseline from GitHub.
When actual version 5134be4d or current deployed source is available, compare read-only. Verify current flag false without repeating successful diagnostic. Do not export environment secrets.
