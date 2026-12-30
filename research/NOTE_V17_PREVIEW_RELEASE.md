# IEUM INVEST — investment note preview integration
박정호 / AI 보조 이음 · 2026-12-31 KST
- Baseline: existing read-only V17 preview branch af25f8d17fc03517a84cd76398fcd6fb1df07e8c. No merge of divergent research branch.
- Reuse exact 19 browser assets from verified research commit 1885d94e48d91b8888ad426ac9ebed4c8f47b06c. CI 52787538728: local UI reload and lifecycle PASS at requested widths 1280/390. New test covers page navigation and existing lifecycle.
- Dashboard change: preview-only 투자일지 link immediately after 분배금 입력, with no production entry. Independent synthetic IndexedDB; no market API, Worker/D1 usage, paid resource or real user records. Cross-device sync absent.
- Preview deployment and actual URL verification pending. No production authorization or changes. PDF deferred until unit acceptance. Optional backup research frozen.
