# IEUM INVEST NOTE — backup security review
Owner: 박정호. AI assistance: 이음.
2026-12-30 KST. Baseline b023b3398726f1ed3ec8a933060a5498768edf05; CI 52753092519 success, 115 configured tests (individual logs not inspected).
## Source review (not independent audit)
Reviewed mixed envelope, crypto and encrypted file source. AES-256-GCM with random 16-byte salt and 12-byte IV, scrypt N=32768/r=8/p=1, fixed format AAD, canonical base64 and post-decryption canonical payload review. Key buffer wiped in finally. File writer uses private temporary directory, 0600 exclusive file, fsync and no-overwrite hard link. Reader bounds input and rejects final-component symlinks on Linux.
## Release blockers
- Synthetic flags are not authentication. Real account ownership, authorization and isolation are unimplemented.
- Node synchronous scrypt and large JSON allocations must not be exposed to untrusted concurrent requests. Browser/Android compatibility, memory budgets and rate limits require design and verification.
- Password minimum 12 JS code units is not an entropy guarantee; strings and plaintext buffers are not guaranteed erased. No password logging or persistence; recovery policy required.
- Trusted parent directory required; parent symlink/path races, crash durability (directory fsync), platform support and cleanup failures are not established.
- 32 MB canonical payload and 86 MB ciphertext limits require worst-case serialization and resource tests; no claim of full capacity.
- Legacy snapshots and mixed timed/untimed revisions of same identity intentionally blocked; migration must preserve records.
- Restore into empty initialized research DB only. No production merge or automatic replacement.
- Independent security review, actual device acceptance and production approval remain mandatory.
## Decision
Keep research-only lock, no actual provider calls, no new paid service, no production deployment. Do not connect real records or expose a network endpoint. UI prototype may use synthetic data only. PDF update deferred until completed unit.
