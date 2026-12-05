# File and folder management

Migration 0002 adds project-scoped materialized directory paths, linked binary asset metadata, timestamps and grouped Trash entries. Existing active file paths are backfilled into explicit parent folders without modifying file IDs or saved Yjs updates. Apply the migration before deploying either service. Stop older application writers during rollout so they cannot write paths without directory records.

An authenticated editor or owner can create, rename, move, duplicate and trash folders. A project row lock serializes namespace changes. Subtree operations validate all target paths first. Rename and move preserve file and folder IDs. Duplication and recovery allocate fresh collaboration IDs, and recovery consumes the corresponding Trash group. Owner-only permanent deletion drops the database reference and attempts to remove an unreferenced Blob. A pre-migration file that shared its path with a directory is preserved and may need renaming before moving that subtree.

The explorer supports folder toggles, context controls, drag-and-drop to a folder or the project root, and multi-select move, copy and Trash. It shows last-modified metadata and saved bytes. For text, saved byte counts measure the encoded Yjs state. Markdown preview renders a limited subset of headings and text without interpreting raw HTML, links or images. The folder selection sets the upload and create destination.

## ZIP behavior

Inspect an archive from the dashboard or the workspace. Import supports a new project or an existing project, preserves empty directories, and identifies unsupported entries. Choose Skip, Rename files or Replace files. Replace asks for confirmation and puts the old file in Trash with its old ID. A conflicting ancestor file can block descendants. Import is transactional, the request can be cancelled, and the UI reports imported, renamed and skipped entries. Request cancellation is best effort.

The server reads at most 3 MiB of compressed data. It walks entries lazily, checks actual expansion and CRC, and enforces 200 entries, 24 path levels, 12 MiB of aggregate expansion, 3 MiB per entry, and a bounded compression ratio. Paths reject traversal, absolute prefixes and unsupported characters. Entries cannot be encrypted, symlinks, or other special Unix files. The server never extracts to the host filesystem.

ZIP export uses one PostgreSQL snapshot of active paths and saved text, with authorized private Blob reads. It preserves original paths and empty folders and supports full-project or folder export. If the open buffer is newer than the persisted file, the workspace waits briefly and asks before proceeding with a saved snapshot. This check covers the current open buffer only. An unavailable binary asset fails the export. Phase 1C takes an explicit preview-source export that loads only saved HTML, CSS and JavaScript, then overrides the active buffer.
