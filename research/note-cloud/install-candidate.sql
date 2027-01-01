-- IEUM INVEST: 박정호 / AI assistance 이음
-- REVIEW ONLY. Do not apply to production before release approval.
-- Derived verbatim from d1-storage.mjs schema. No DROP or existing table changes.
CREATE TABLE ieum_note_sync_owner (owner TEXT PRIMARY KEY,generation INTEGER NOT NULL CHECK(generation>=0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1048576)) STRICT;
CREATE TABLE ieum_note_sync_head (owner TEXT NOT NULL,locator TEXT NOT NULL,generation INTEGER NOT NULL CHECK(generation>0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 4096),PRIMARY KEY(owner,locator),FOREIGN KEY(owner) REFERENCES ieum_note_sync_owner(owner)) STRICT;
CREATE TABLE ieum_note_sync_revision (owner TEXT NOT NULL,locator TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),iv BLOB NOT NULL CHECK(length(iv)=12),tag BLOB NOT NULL CHECK(length(tag)=16),data BLOB NOT NULL CHECK(length(data) BETWEEN 1 AND 1048576),PRIMARY KEY(owner,locator,revision),FOREIGN KEY(owner,locator) REFERENCES ieum_note_sync_head(owner,locator)) STRICT;
CREATE TABLE ieum_note_sync_guard (ok INTEGER NOT NULL CHECK(ok=1)) STRICT;
