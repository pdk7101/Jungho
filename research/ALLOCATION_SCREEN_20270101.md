# Independent allocation screen — 박정호 / AI 보조 이음
- Parent/recovery: 4de5410f5a202b4dfc6b7c01349b9b51361b82bd; production baseline remains 0c9788cf8d850960a96f4050663cc42f009cc025. Previous transfer CI 52993568439 passed.
- Reuses the three transferred engines without modification. New standalone UI, fixed synthetic KR/US labels and evidence, editable budget, ratio, spent amounts, weights, signals, sessions; no default budget/ratio and no approved opportunity policy. No actual data, persistence, credentials, API, orders, production UI integration or deployment.
- Run locally from branch root: node scripts/allocation-screen-server.mjs; open the printed loopback URL. Dedicated route allowlist, no external connections, no form transmission.
- New local syntax and HTTP boundary tests passed. Local browser executable unavailable (exit 127); standalone browser CI added and pending. It exercises submission, HOLD, overflow, overspent, stale-result clearance, recovery, layout and storage checks. No repeated engine or former dashboard test.
- PDF and production promotion remain on hold. Actual data wiring and user acceptance are NOT complete. No default allocation policy adopted.
