# Encrypted list page experiment — 2026-12-31 KST
IEUM INVEST — 박정호 / AI assistance 이음

## Scope and recovery
Predecessor: d7f5114f87fccd6dca633cddc9eb2b0c4f6c90a0.
Last incremental-vault baseline: 4387e8a (Actions run 52888904923).
Independent synthetic SQLite experiment; no changes to existing vault, UI, operating branch, or market data. No secrets, paid services, provider calls or production deployment. SERVICE_MODE unchanged; PDF deferred. Recovery: retain predecessor and incremental vault unchanged; this commit is an experimental checkpoint, not a replacement for the operating recovery point.

## Local evidence
Node 24.24.0, five new tests passed. Existing suites not rerun. First/mid/last/empty pages matched the existing unfiltered listing contract. All ordinary nonempty pages read two returned rows (root and page), under the 22-row acceptance bound. Authenticated owner/generation/page binding, wrong key, ciphertext alteration, page swapping, stale generation, missing page/root and transaction rollback verified.

| Synthetic notes | Returned read rows | Page read ciphertext bytes | Mean read CPU ms (5 samples) | Full rebuild CPU ms | Rebuild ciphertext bytes | DB file bytes |
|---:|---:|---:|---:|---:|---:|---:|
|10|2|1735|0.5904|25.093|1735|12288|
|50|2|3479|0.6462|17.881|8657|24576|
|100|2|3482|1.4896|29.642|17312|32768|
|1000|2|3520|0.3528|469.287|174861|217088|

Previous 100-note incremental list: 101 returned rows, 32212 ciphertext bytes, mean read CPU 2.60 ms. Snapshot baseline read 146387 ciphertext bytes. New page read reduces returned rows ~98%, bytes ~89% versus incremental baseline. Measurements are independent runs, not controlled billing measurements. CPU timing is noisy; bytes exclude IV/tag and SQLite overhead. File size is for separate experimental index only, not a replacement for vault size. 1000 is a research stress fixture, not a new vault limit.

100-note single-title edit: experimental full rebuild 17307 ciphertext bytes, 6 insertions plus 6 deletions, 7.916 ms CPU. Previous incremental single-record edit: 1485 ciphertext bytes, 3 changed rows. Experimental index alone writes ~11.7 times those ciphertext bytes, plus canonical vault writes if integrated. Full rebuild is **not selected for production**. No need to repeat this benchmark unless implementation changes. Only new path-scoped free standard public-repo CI is requested; CI outcome separately verifiable.

## Follow-on design and acceptance
1. Use canonical source generation and a transaction shared with future index updates; preserve owner/access and all existing backup/restore semantics. Require expected generation from trusted source, not a client-supplied stale token. Fail closed on mismatch. Independent rollback anchor is still required; this prototype does not prevent rollback of both vault and index.
2. Evaluate compact authenticated directory and stable paged summaries with changed-page writes; use synthetic insert/edit/remove/restore that affect first/middle/end and page boundaries. Reuse read cap <=22 returned rows for a normal page; compare combined vault plus index write bytes and rows with 1485 bytes/3 rows baseline and document quota tradeoff. If no material overall resource benefit, close optimization and retain verified incremental vault. No unbounded rewrite or hidden background rebuilding.
3. Integration only after atomic source/index fault-injection, stale/parallel writer rejection, wrong-owner and key-rotation tests, full legacy backup restoration rehearsal and security review. Index is disposable derived data; if stale or corrupt, mark unavailable, never overwrite canonical data. Prototype checks requested page only, not every unrequested page. No automatic migration, category/search/trash integration, or live access.
4. Once an independent unit is accepted, preserve immutable commit evidence and update status; production deployment and PDF remain locked pending applicable approval.
