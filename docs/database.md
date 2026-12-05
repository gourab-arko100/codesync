# Database

The migration in `packages/db/drizzle` defines eight tables. A project owns its memberships, hashed invitations, file records, task cards, messages and activity events. Membership links one Clerk user to one project and carries a project role. Messages and activity reference users for attribution. File paths are unique within a project and file IDs stay fixed on rename. File records store binary Yjs state.

Apply the committed migration with `npm run db:migrate`. For a schema change, run `npm run db:generate`, inspect the generated SQL, test it against an isolated database and commit the SQL and metadata together.

User rows are retained with anonymized display details on a verified deletion event because messages and activity reference their IDs. This is a partial account lifecycle. Projects owned by a deleted user require an ownership recovery workflow.

Migration 0001 adds a nullable files.deleted_at column and replaces full path uniqueness with a partial unique index on active files. Run npm run db:migrate before starting the updated services. Existing rows remain active. Restore copies persisted Yjs state into a fresh UUID and removes the tombstone in the same transaction.

Apply migration 0002 before switching web and realtime writers. It creates folders and binary asset metadata and inserts active parent folders for existing nested files. Existing file IDs and Yjs states are preserved.

Migration 0004 adds project metadata, archive state, private per-user project preferences, and user profile/editor settings. Existing identifiers and source states are preserved. An activity trigger updates the project timestamp.
