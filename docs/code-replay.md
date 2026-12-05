# Historical code replay

Open Code replay from the project overview, version history, workspace palette or a contribution file link. View retained snapshots and future recorded file checkpoints together or filter by file lineage, folder, date range, snapshot and checkpoint type. Binary snapshot entries show metadata. Use version history if an authorized owner needs to restore a retained snapshot.

Replay shows actual server-saved versions. Previous phases only provide history where snapshots survive. The realtime service samples future merged and persisted Yjs state once per document generation per time bucket. It deduplicates consecutive identical states and skips credential paths. If the replay operation fails, a savepoint preserves the active document write. An editing signal still does not prove authorship. Replay does not attach a contributor to a merged document state.

The read-only Monaco viewer uses an isolated model, with no collaboration provider and no execution controls. Play, pause, restart, step, seek and 0.5× to 8× speeds advance through available checkpoints. The delay between displayed checkpoints is paced for viewing. It does not reconstruct wall-clock typing or interpolate missing edits.

Defaults are 80 recorded rows and 16 MiB per project, 30 days retention, and 120 seconds between samples. The viewer reports retained recorded bytes separately from snapshot storage. Configure matching CODESYNC_REPLAY_ENABLED, CODESYNC_REPLAY_CHECKPOINTS, CODESYNC_REPLAY_RETENTION_DAYS and CODESYNC_REPLAY_INTERVAL_SECONDS settings for web and realtime. The enable flag controls future recording. Read access to existing snapshot history remains subject to membership.

Use npm run platform:maintenance -- replay for a dry run and add --apply to delete expired recorded rows in batches of at most 200. Normal recording prunes expired rows and enforces project caps. Cold projects need the maintenance job for physical cleanup. Replay removal does not delete active source, review copies or snapshots. There is no exact contributor filter because merged state lacks dependable authorship.
