# IEUM INVEST — preview asset repair (2026-12-31 KST)
박정호 / AI 보조 이음
- User capture: first preview deployment 7d4990c accepted by Pages but logo broken and account data/management remained loading. Actual HTTP asset failure cause is not directly verified.
- Rebase *tree* on the exact deployed V17 preview baseline 5d09c464f7a647092ea27672598ed3d3817d1340, preserving its existing files byte for byte except targeted dashboard entry and preview packaging. Keep old candidate commit in history. No production branch or deployment change.
- Reuse verified journal modules unchanged; add all 19 required files to the isolated preview bundle only, leaving production allowlist and schedule unchanged.
- Previous local UI CI 52787538728 and integration CI 52788171521 remain evidence; no repeated backup research.
- Cloudflare configuration and deployed asset requests remain to be checked; do not claim repaired live screen before user confirmation. No real market call or new paid resources.
