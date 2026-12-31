# IEUM INVEST — preview asset repair (2026-12-31 KST)
박정호 / AI 보조 이음
- User capture: first preview deployment 7d4990c accepted by Pages but logo broken and account data/management remained loading. Actual HTTP asset failure cause is not directly verified.
- Rebase *tree* on the exact deployed V17 preview baseline 5d09c464f7a647092ea27672598ed3d3817d1340, preserving its existing files byte for byte except targeted dashboard entry and preview packaging. Keep old candidate commit in history. No production branch or deployment change.
- Reuse verified journal modules unchanged; add all 19 required files to the isolated preview bundle only, leaving production allowlist and schedule unchanged.
- Previous local UI CI 52787538728 and integration CI 52788171521 remain evidence; no repeated backup research.
- Cloudflare configuration and deployed asset requests remain to be checked; do not claim repaired live screen before user confirmation. No real market call or new paid resources.

## Production acceptance gate
- User confirmed preview dashboard, journal entry and dark theme via screenshots; CI 52791874139 passed. No repeat of unchanged backup tests.
- User authorizes production deployment after preview completion and final acceptance, not before.
- Existing portfolio-sync.js blob matches deployed baseline 5d09c46. Device recovery is intentionally restricted to stable origins pdk7101.github.io and jungho-v17-preview.pages.dev; never copy tokens across origins or embed them in source.
- Current journal entry is preview-host-only and uses storage=local with a synthetic IndexedDB namespace. Production release must explicitly separate real local records from synthetic fixtures, use a stable origin and preserve existing portfolio storage. Do not claim cross-device journal sync.
- Before deployment: review production asset allowlist, real-record storage boundary and recovery, verify changed integration only, preserve current production recovery commit, then deploy and confirm stable-origin existing portfolio connection. No live market API calls, paid resources or PDF updates before unit completion.

## Personal journal candidate — 2026-12-31 KST
- Reuse existing CRUD, lifecycle, transport, backup and UI modules with an explicit personal scope and a registered, separate IndexedDB handle. No synthetic records migrate; exact canonical origin and page path are required for personal UI.
- Personal encrypted backups use a distinct authenticated format and file extension. Restore remains restricted to an empty store, without cross-device background sync or external requests. Existing research format remains unchanged.
- Browser acceptance uses intercepted requests and synthetic fixtures only. New CI gate checks personal CRUD, reload, trash/restore/purge, encrypted backup and cross-mode rejection; no live portfolio credentials or provider calls. Actual browser verification is pending CI. Production workflow and asset allowlist remain unchanged; no operational deployment.
- Existing local store and backup size limits are retained. Personal data is local to the user's browser; it is not encrypted at rest in IndexedDB. Exported backups are encrypted. Clear-site-data can delete browser records.

## Release candidate — current main 0c9788cf8d850960a96f4050663cc42f009cc025
- Personal browser acceptance passed in CI 52874815461 on a4310a6. Reuse all 19 journal assets byte-for-byte; only insert link alongside payout in current main dashboard, not merge the divergent preview branch.
- Normal scheduled Pages build keeps the existing schedule and collection steps, adding only the journal asset allowlist. The explicitly named static-only release commit instead overlays the latest successful Pages artifact, checks the dashboard matches the approved base, changes only the dashboard/index cache version plus 19 journal assets, and skips all market update scripts. If the artifact cannot be recovered or baseline mismatches, fail closed.
- Candidate CI is read-only and validates artifact overlay without publishing. Production main remains unchanged until final acceptance. No new Workers, DBs, provider calls or paid resources.
