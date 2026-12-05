# Architecture

`apps/web` contains the App Router marketing pages, server-rendered dashboard and workspace, authenticated server actions and download route. Client panes handle editing, workspace state and collaboration connections.

`apps/realtime` runs a persistent Node process with document and project-event endpoints. Both use server-verified Clerk sessions and shared database membership. Vercel handles HTTP only.

`packages/shared` owns request schemas and role decisions. `packages/db` owns the Drizzle schema, pool and migrations. Project creation and changes run in transactions. Authorization-sensitive web writes and membership changes serialize on a project row. Project-scoped reads on the workspace and export use a shared row lock.

Keep a single collaboration instance for this version. PostgreSQL merges persisted CRDT states when writers overlap. A distributed deployment would also need live replication between instances.

PostgreSQL tracks Trash through a nullable file deletion timestamp. Restore copies the saved state into a fresh document ID so an earlier offline document cannot reconnect to the restored version.

The workspace passes the active Monaco buffer to a browser execution panel. Trusted runtime assets load lazily from the web build. Programs execute in a disposable worker inside a unique-origin frame. Preview combines authorized saved project text with the active editor buffer and keeps preview scripts off the document thread. No server or database schema changes are needed.

Migration 0002 adds explicit materialized folder records and private asset metadata. Project-scoped transactions validate and update folder subtrees. Binary contents remain in Vercel Blob. The sandbox still receives only project preview source and has no link to authenticated Blob access.

The inbox and workspace chat share PostgreSQL conversations and the same command/query service. Render hosts a dedicated /messaging socket separate from Yjs. HTTP continues to support history, commands and authorized private attachments.

Phase 1E keeps a bounded set of mounted Monaco document components and multiplexes their Hocuspocus providers on one transport. A second view of the same file shares its model and provider. PostgreSQL persists editor preferences and project lifecycle metadata. The browser persists only account-scoped panel layout locally.

## Phase 1F project work

Project write transactions share one project lock to coordinate task ordering, restores, ZIP replacement and snapshot creation. Realtime document saves take a shared project lock and recheck the document ID. The task aggregate uses separate tables for assignments, checklist and subtask entries, prerequisites, comments, attachments and code references. Membership deletion removes assignments for that project at the database level.

Contribution views combine the append-oriented project feed, a per-member/document/hour editing signal relation, and a separate self-reported table. No contribution query reads chats or execution output. Retained snapshot entries refer to per-project deduplicated Yjs state or existing private binary assets. Detailed behavior is covered in [task management](task-management.md), [contribution tracking](contribution-tracking.md) and [version history](version-history.md).

## Phase 1G platform layer

Notification rows are created in the same PostgreSQL transaction as supported events. Separate user-scoped read states, category settings and project mutes keep delivery private. The realtime notification socket sends a badge and revision. Browser clients re-fetch authorized notification data.

Platform role decisions live outside project membership. Admin writes record a separate audit entry with the target and reason. Moderation exposes narrow report evidence through an individually audited action. Account deletion blocks new application access before provider deletion and preserves shared referential records.

Bounded maintenance work uses PostgreSQL transactions. Provider deletion jobs follow committed metadata retirement. See [operations](operations.md) for the job modes and [security audit](security-audit.md) for remaining limits.

## Phase 2A application boundary

The Next.js server constructs an explicit provider payload from authorized context and exposes it for review. Confirmed requests rebuild the payload and compare the digest before reserving quota and calling Gemini. The realtime service handles accepted Monaco edits through the existing Yjs binding. No AI route writes persisted Yjs state directly.

Private conversation turns, question sets, mock sessions and structured feedback are stored separately from project activity. The usage ledger records feature, outcome and token counts without payloads. See [AI security](ai-security.md) and [AI usage limits](ai-usage-limits.md).

## Phase 2B collaboration services

Code reviews capture bounded immutable Yjs states under the project write lock. Status changes and discussion decisions refer back to the captured fingerprints. Monaco resolves stored relative ranges only against the original active document generation. Suggestion verification calculates the expected next saved source before the editor applies a change.

Replay checkpoints occupy a separate bounded relation. The realtime document save holds its existing project and document locks, then attempts checkpoint recording inside a savepoint. The replay page reads saved versions into isolated models. Debugging uses invitation-scoped sessions and explicitly shared text. The existing authenticated project socket announces a revision after committed collaboration events. Payload content stays in scoped HTTP reads.

## Academic export pipeline

The project academic route loads authorized metadata and bounded history lists. Server actions use project row locks and existing membership checks. Reports query task, review, editing, activity and contribution tables and retain immutable versioned data in `academic_reports`. PDF rendering runs on demand in a Node route. Documentation rows reference normal Yjs-backed Markdown files. Submission validation builds a bounded plan from snapshot or live saved content, then repeats authorization and byte hashing at generation. Optional retained ZIP assets use existing private storage and orphan maintenance. Migration 0016 adds the academic tables and removes member profiles on membership deletion.

## Classroom authorization and persistence

The Phase 3A tables add faculty capability, classroom membership and scopes, hashed invitations, versioned assignment policies, teams, scoped project links, extensions, submitted attempts, immutable retained ZIP bytes, rubric versions and evaluation histories. Existing platform and project roles remain distinct. The classroom row lock is the write serialization boundary. Official submission also acquires the authorized project write lock before package validation and snapshot creation. The ZIP and attempt commit in one PostgreSQL transaction. Metadata, receipts and evaluator feedback refer to the retained attempt. The source viewer reads a bounded text entry from that artifact, uses read-only Monaco and has no realtime document connection.

## GitHub integration

The optional web-only service uses official Octokit REST, GitHub App user authorization, encrypted access and refresh credentials, and a per-user single-use PKCE state. The project connection stores provider identifiers, a base SHA and bounded Git blob map. Staging retains selected bytes. Project row locks serialize stage and synchronization mutations. Preparing creates atomic Git objects. Non-force push checks the branch and verifies the returned head. Pull compares pinned revisions before snapshot-backed application with fresh document IDs. Signed webhooks update advisory metadata and leave the source tree unchanged.

## Phase 3C execution

The registry is shared by the workspace and runtime administration. Compilation is limited to trusted browser-bundled tools, while execution occurs in disposable sandbox workers. Multi-file runs use a bounded authorized project text snapshot. SQLite uses its private in-memory database. Presets and tests are browser-local; no execution worker contacts a CodeSync service.

## Remediation boundaries

The workspace checks current Clerk identity before mounting project client state. Viva stores accumulated server-clock active time and a start marker. Report access uses membership-bound grants. GitHub operations use a seeded singleton PostgreSQL policy held within authorized operation transactions. Migration 0025 adds the clock and policy; 0026 adds grants.
