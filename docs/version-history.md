# Version history

Open Version history from the project overview or File history from an editor tab. Snapshots list the creator, timestamp, type, description, file count and logical saved-state size. Search by name, description or creator and filter by snapshot type. Browse entries, download one file or export a ZIP. Compare two snapshots or compare a snapshot with the current persisted project. Project comparison flags changes in saved paths, representations or asset references. Monaco compares decoded text on demand. Binary entries are download-only.

A snapshot reads the persisted PostgreSQL tree under a project transaction lock. The same lock coordinates with realtime saves and project mutations. Wait for Monaco to sync before taking a snapshot. Unsynchronized local changes are outside the boundary. Yjs document bytes are hashed and deduplicated per project. Snapshot records reference immutable private binary objects already present in the project.

Editors and owners can create snapshots. Only owners can restore or delete a snapshot. Before a full or selective restore the transaction creates or reuses an automatic checkpoint of the previous state. ZIP import in Replace mode creates an automatic checkpoint when it would replace an active file. Ordinary edits and soft deletion leave no automatic checkpoints. Restoring an already identical active tree keeps the existing recovery backup rather than creating a redundant one. At the retention cap, restoring an automatic checkpoint may require freeing space for a separate backup. Full restore replaces the active tree while preserving existing Trash. Selective restore requires a free path or explicit replacement of the same file lineage. The source snapshot is protected during the restore. Unavailable binary bytes abort before replacing any live file.

Restored files receive new document IDs. Realtime storage verifies that the old ID still exists as an active document before accepting a save. Old tabs and offline queues cannot write to the new ID. Reopen the restored file to work on it. Full replacement makes existing direct references to the retired IDs unavailable. File version history follows the stored lineage. Use Git or an independent backup for offsite copies.

The default cap is 20 snapshots per project. Set the web environment value CODESYNC_SNAPSHOT_LIMIT to an integer from 3 to 30. The service reserves capacity for an automatic checkpoint, prunes older automatic snapshots on demand, and reuses identical automatic checkpoints. Manual snapshots are removed only by owners. Limits include 150 files, 350 folders, 40 MiB per snapshot, and 128 MiB of logical retained state per project. Metadata and deduplicated text data are cleaned after snapshot removal. Existing private assets are protected while referenced by any active or trashed file, task attachment, or snapshot. Removing or evicting the final snapshot reference retires unreferenced binary metadata in the transaction and attempts Blob cleanup after commit. Failed provider deletions still require operator reconciliation. Without provider credentials, a retained binary can be listed but cannot be downloaded or restored.

ZIP export and binary restore preflight are bounded but can hold a project lock while reading private storage. Slow or missing provider objects can block that request. Large project history and provider recovery should be tested against staging before deployment.

## Phase 2B replay and review comparison

Open a retained snapshot in Code replay to browse its available file states. Reviews can copy bounded file states or binary fingerprints from two snapshots, and these copies remain tied to their reviewed revision. Replay queries never mutate the source tree. Snapshot restoration still uses the existing backup and fresh-document generation workflow. See [code replay](code-replay.md) and [code review](code-review.md).

## Snapshot-based academic submissions

Choose a whole retained snapshot for a package's source folder. The builder uses the stored Yjs text, archived folder paths and private binary references. Optional documents and supporting files come from the live saved project, and chosen generated reports use their retained data. Validate after replacing a snapshot or any selected live content. The manifest identifies the selected snapshot and hashes each included entry.

## GitHub recovery and history

GitHub commits are provider records. A destructive or additive pull first makes a local recovery checkpoint when it applies file changes. The checkpoint description includes the prior GitHub base SHA. Project restoration changes saved local files only and creates pending source changes against the linked base. Official classroom attempts retain their separate artifact and version history.
