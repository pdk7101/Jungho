# IEUM INVEST quota policy — 2026-12-29
Owner: 박정호; AI assistance: 이음.
Official sources:
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/observability/metrics-analytics/
Free D1: 5M reads/day, 100k writes/day, 5GB account storage, 500MB per database. Reset midnight UTC (09:00 KST). Free limit exhaustion rejects queries rather than charging overages. No automatic plan upgrade.
GraphQL d1AnalyticsAdaptiveGroups exposes rowsRead and rowsWritten; analytics is not an atomic remaining-quota counter. D1 response meta rows_read and rows_written provide per-query accounting; indexes and reservation overhead count.
Keep existing release lock. Do not require a new paid service or expose tokens. Actual analytics authorization, freshness and plan status remain unverified. Prefer bounded optional ingestion and preserve capacity for existing workloads. No production activation based solely on screenshots.
