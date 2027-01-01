#!/usr/bin/env bash
set -euo pipefail
dest="${1:?destination required}"
mkdir -p "$dest/research"
cp research/note-ui-preview.html research/note-local-ui-transport.mjs research/note-local-backup-client.mjs research/note-local-backup-restore.mjs research/note-trash-backup-state.mjs research/note-local-backup-crypto.mjs research/note-local-backup-snapshot.mjs research/note-local-empty.mjs research/note-local-purge.mjs research/note-local-list.mjs research/note-local-lifecycle.mjs research/note-local-db.mjs research/note-local-store.mjs research/invest-note.mjs research/note-trash-ui-client.mjs research/note-trash-ui-adapter.mjs research/note-trash-backup-panel.mjs research/note-trash-backup-ui-client.mjs research/note-trash-backup-file-ui.mjs research/v17-note-entry.mjs "$dest/research/"
