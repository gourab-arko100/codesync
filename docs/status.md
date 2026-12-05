# Phase 1 implementation checklist

## Implemented in source

- npm workspace, strict TypeScript, migrations, environment examples and Vercel/Render configs.
- Public home, feature, walkthrough, about, help, privacy, terms, login, signup and custom 404 routes.
- Clerk session protection, lazy user creation, verified deletion webhook and private project creation.
- Project membership roles, one-use invitations with expiration, member removal and permissions rechecks.
- Monaco text editing, nested file paths, file creation/rename/deletion, filename filtering, text ZIP export and project activity.
- Authenticated Hocuspocus, Yjs state merge, document awareness, in-session offline cache and read-only access.
- Project chat history, timestamps, validated sends, rate limits, nonce deduplication and WebSocket refresh.
- Four-column task board with task creation, status selection and deletion.

## Partial

- Projects and dashboard. No metadata editing, templates, deadlines, favorites, archives, duplication, public publishing or advanced dashboard views.
- Authentication and teams. Google and GitHub depend on Clerk instance setup. Profile editing, self-service deletion, account management is pending.
- IDE and files. One open file, basic file list, text upload/download, duplication, Trash and recovery, and persisted text ZIP export. Advanced IDE work such as split view and full-text search remains outside this milestone. The theme toggle applies to the current workspace session.
- Collaboration. Two-account acceptance test is included. Live deployment, reconnect and offline integration verification require external credentials. Offline edits are limited to an already-open authenticated document. Phase 1B adds server-verified names.
- Messaging and tasks. Phase 1D adds the dedicated messaging interface and shared project chat. Task statuses use a control; task assignment, calendar and advanced task management remain open.
- Contribution tracking. File and task changes appear in an activity feed. No line-level attribution, manual contributions, charting or reports.
- Security and operations. Fixed quotas and authorization boundaries exist. Comprehensive load testing, admin actions, audit logs, retention and lifecycle tooling are pending.

## Unimplemented

- Version snapshots and version restore.
- Notifications, admin and moderation.
- Remaining advanced workspace, team, project, task and reporting features from the brief.

No hosted deployment has been created.


## Collaboration and file milestone update

- Text upload accepts UTF-8 files up to 128 KiB. Downloads and ZIP export use the last persisted state and exclude Trash.
- Editors and owners can duplicate saved text, move active files to Trash and restore into a free path. A restore creates a new collaboration ID and consumes the Trash entry.
- Owners can revoke pending invitations and switch non-owner members between editor and viewer. The document server compares the full current role and rejects soft-deleted file IDs. Idle sessions are checked every five seconds.
- Existing file IDs, paths and saved states remain valid after migration 0001. This update adds an index for active paths and one for Trash queries.
- Pending in the file milestone are explicit folders, subtree operations, binary Blob storage, streamed ZIP imports, browser-level authenticated access tests and release-grade WebSocket load testing.

## Verification of this update

Clean offline npm ci, TypeScript, ESLint, Vitest (14 cases), and the Next.js production build passed. The recovery case covers state preservation, active-path reuse and rejection of a stale collaboration ID. Three Playwright public browser checks passed in Edge. The authenticated collaboration case was skipped because it requires two Clerk storage states and a configured test database.

## Phase 1C browser execution

- JavaScript, esbuild-wasm TypeScript transpilation and Pyodide Python use the isolated browser runner. The console includes Stop, timeouts, input, output, elapsed time, history, and copy and clear controls.
- Website preview supports relative HTML/CSS/classic JavaScript references, an active Monaco buffer override, opt-in local auto-refresh, viewport presets and custom sizing, fullscreen and a preview console.
- Preview interaction uses a limited DOM bridge. Arbitrary DOM APIs, npm packages, external resources and unbundled Python packages remain unavailable.

### Phase 1C verification

Clean npm ci, npm run typecheck, npm run lint, npm test (17 passing), and npm run build passed. Playwright on Edge completed with eight passing and one skipped. The runtime cases verified the requested numerical/greeting outputs, syntax and Python exception reporting, stdin, disposing a busy worker, denied network/storage access, withheld Python JS globals, and relative CSS/JS with click handling. The signed-in two-account collaboration case needs Clerk storage states and a live test database. The browser suite completed against a manually started production server using a temporary Playwright config because the default Windows npm server teardown stalled after reporting the test cases.

## Phase 1B completion audit

| Area | Status | Evidence and remaining work |
| --- | --- | --- |
| Explicit directory records, migration, empty/nested folders, rename/move, copy, grouped Trash/recovery and stable Yjs IDs | Implemented and tested | PGlite ran migration 0002 over an existing saved nested file. A subtree test verified same IDs on move, new IDs on recovery, duplicate, cycle and destination rejection. Live simultaneous writers, active rename and folder move remain integration cases. |
| Explorer, drag/drop, individual text/file operations, bulk operations and previews | Partially implemented | Nested tree, context controls, drag/drop, asset metadata, image preview, and bulk move/copy/Trash wired. Markdown displays headings and text. Comprehensive explorer browser tests and a full Markdown renderer remain open. |
| Private Vercel Blob | Implemented but external integration testing blocked | Private SDK calls, authenticated download/preview, signature and byte limits, 25 MiB project quota, progress, request cancellation, reference-aware purge and orphan dry-run script. Tests cover local type/size validation. Live uploads, reads, authorization, quota and deletes require a test token. PDF and supported image types only. |
| ZIP inspection, import and export | Partially implemented | Dashboard and project routes support inspection, text-only import, Skip/Rename/Replace, empty folders, nested paths and text and binary exports. Unit coverage exercises lazy archive reading and traversal/symlink/expansion rejection. Live import/export and binary round-trip were not verified. Saved snapshot checks cover only the open editor. |
| Verified identity, permission lifecycle and active files | Implemented but external integration testing blocked | Awareness binding test confirms server name replacement and rejects another connection's claimed ID. Owner transfer and leave actions are serialized. Credential-gated browser scenario covers active file moves and viewer downgrade. |
| Offline and cache handling | Partially implemented | Pending indicator, authorized in-session cache reuse, reconnect via provider, cleanup on denial/account change. Offline restart and cross-tab deletion verification remain open. |
| Realtime capacity and restart | Partially implemented | Added socket/frame/rate limits, shared revision lookups and bounded membership checks. Eight local rejection probes passed. Authenticated concurrency, persistence across restart, database query frequency and server-memory/load measurements remain open. |
| Phase 1C runtime regressions | Implemented and tested | Edge ran runtime cases for JavaScript, TypeScript, Python, stdin, cancellation, errors, relative preview interaction and network/storage isolation. Project binary asset delivery inside the Phase 1C sandbox remains unsupported. |

Phase 1B is neither implementation-complete nor verification-complete. The Phase 1B gaps remain open during Phase 1D.

### Phase 1B verification in this workspace

Clean npm ci, TypeScript, ESLint, npm test (23 passed) and the production build passed. The repository Playwright command against an externally started production server produced 8 passed and 1 skipped in Edge. The skipped test requires two Clerk test sessions, a configured database and the local realtime service. Live Blob and authenticated load tests were not run. The initial local runs found and corrected a render lint failure, an incomplete PGlite test schema, and the Windows Playwright teardown issue. See testing.md for the measured loopback results.

## Phase 1D implementation audit

| Area | Status | Evidence and limitations |
| --- | --- | --- |
| Legacy message preservation and conversation schema | Implemented and tested | PGlite applied migration 0003 to legacy out-of-order messages and verified chronological history and automatic project chats. |
| Group and direct delivery, history, edit/delete, replies, reactions, pins, search, receipts, requests, blocking, mute and archive | Implemented and tested with local fixtures | Shared service and loopback WebSocket tests exercise ownership, authorization, consent, deduplication, delivery, reconnect and revocation; live Clerk and Neon verification remains blocked. |
| Inbox, workspace chat, presence, and developer sharing | Implemented but external integration testing blocked | The two surfaces use the same store. The build includes authorized Monaco/console share actions and safe text formatting. Real signed-in interactions and mobile visual QA remain to be verified. Presence is per conversation on one server. |
| Private attachment integration | Implemented but external integration testing blocked | Local tests verify staged-attachment ownership and soft-deletion filtering. Live Blob uploads, reads, cancellation and orphan cleanup need a configured test store. Office documents remain unsupported. |
| Advanced Markdown, full older-cache revision reconciliation, and application notifications | Partially implemented | Basic inline formatting and mentions are inert. Refreshing the newest page reconciles deliveries. Older cached edits may need a reopen. Mention notifications are outside this phase. |

Phase 1D has remaining implementation and external verification work. Phase 1D limits remain open during Phase 1E.

### Phase 1D verification in this workspace

Clean npm ci, TypeScript, ESLint, Vitest (31 passed, including eight messaging tests), and the production build passed. Playwright completed against a manually started production build with nine passed and two skipped in Edge. The skipped signed-in collaboration and direct-message cases require two Clerk browser states and a test database. Local messaging integration uses real migrations in PGlite and the real WebSocket handler on loopback with an injected fixture token verifier. The native Clerk/Neon integration, real private Blob operations, and production capacity were not verified.

## Phase 1E completion audit

| Area | Status | Evidence and pending work |
| --- | --- | --- |
| Multiple tabs, pinning, reorder, close/reopen, pending-close guard | Implemented and tested with local fixtures | The tab reducer verifies limits, ordering and preservation of protected pending tabs. Signed-in browser exercise for Monaco view restoration remains credential-gated. |
| Two editor views, layout, status and collaboration | Implemented but external integration testing blocked | Real local Hocuspocus test confirms two separate documents share one socket and do not leak state across document IDs. Same-file Monaco uses a shared model. Split interactions, remote cursors, reconnect and viewer changes in the deployed app require authenticated browser testing. |
| Project search and palette | Partially implemented | Local tests cover content/name filters, regex and bounds. Worker cancellation and site UI navigation require signed-in testing. Search covers persisted files and path-fragment filters. Project-wide replacement and remappable shortcuts are deferred. |
| Editor settings and diagnostics | Partially implemented | Fixture verifies private PostgreSQL preferences. Open-model Monaco markers and source-located transpilation issues are displayed. Arbitrary runtime stack traces are not converted into diagnostics. |
| Dashboard, templates, overview, archive, metadata, favorites, restore and delete | Implemented and tested with local fixtures | Migration preserves existing saved text and chat. Fixtures verify starter files, folders, permissions, archive mutation rejection, metadata, favorite privacy and duplicate isolation. Signed-in overview interactions are credential-gated. |
| Binary duplication | Implemented but external integration testing blocked | Copies use bounded private Blob reads and new objects, with rollback cleanup. A configured Blob test store is required for a live round trip. |
| Team and account settings | Partially implemented | Existing team operations remain available, with a copyable newly issued invitation link. Users can edit profile metadata and refresh their Clerk picture. Account deletion and ownership handoff for deletion are not implemented. |

Clean npm ci, typecheck, ESLint, 37 Vitest tests and the production build passed. Edge Playwright reported 10 passed and 3 skipped. The skipped IDE, collaboration and direct messaging cases require Clerk browser states, PostgreSQL and local realtime. Live Blob also requires credentials. Phase 1B and Phase 1D outstanding items above remain open. Phase 1E is neither implementation-complete nor externally verification-complete. Earlier milestone sections are historical. The Phase 1F audit below describes the current project-work features.

## Phase 1F completion audit

| Area | Status | Evidence and remaining work |
| --- | --- | --- |
| Task CRUD, assignment, priority, deadline, labels, categories, checklist, subtasks, comments, archive and Trash | Implemented and tested | PGlite exercised the authenticated actions, incremental backfill, invalid assignments, scoped links, checks, comments, archive and recovery. |
| Kanban, optimistic moves, keyboard ordering, views and task details | Implemented but external integration testing blocked | Tests verified ordered concurrent calls and restoration of persisted ranks. Signed-in interaction, drag-and-drop, calendar and assistive technology still need browser testing. |
| Dependencies and completion tracking | Implemented and tested | Integration tests cover incomplete prerequisites, cycle rejection, first completion, reopening and completion deduplication. |
| IDE and chat task integration | Implemented but external integration testing blocked | Workspace preserves the editor while task details are open. The build includes selection and console error actions, code-range navigation and task permalinks shared through project chat. Signed-in browser verification is pending. |
| Task attachments and binary retention | Implemented but external integration testing blocked | Scoped private routes and quotas are in place. Local fixtures prove reference protection and failure rollback. Upload, download and cleanup against a live private Blob store need verification. |
| Contribution tracking, ownership and privacy | Implemented and tested | Local tests cover actor attribution, authored data, date and actor isolation, private-message exclusion, database deduplication and first completion. Authenticated Hocuspocus ingestion and replay across a real reconnect still require integration verification. |
| Contribution dashboard and individual summaries | Partially implemented | Summaries, role, assignments, timeline, categories and page-scoped metrics draw from the database. Direct manual attachments, automatic documentation classification and exact editing attribution are unavailable. Historical membership and role reconstruction and a separate retention job are pending. |
| Snapshot creation, comparison, export and restoration | Implemented and tested | Local tests cover real Yjs text, both comparisons, snapshot ZIP export, selective and full restore, retention capacity, concurrent requests, stale IDs at the read boundary and abort on unavailable binary. Real Blob restore, PostgreSQL lock contention and offline browser reconnection still need integration verification. |
| Snapshot UI, permissions and performance | Implemented but external integration testing blocked | Owner-only restore and deletion are enforced on the server. The build includes search, type filters, pages, lazy Monaco diff and binary download. The authorized workflow and load limits need staging verification. |

Known limits include snapshot reads of the persisted tree only, direct references to old IDs after a restore, no permanent task purge, bounded historical queries, and best-effort Blob deletion after a committed metadata retirement. The duplicate-Yjs import warning appears during the production build. The local suites passed, but signed-in behavior related to that warning remains unverified.

Phase 1F is neither implementation-complete nor verification-complete. Earlier Phase 1B–1E limitations above still apply. No hosted deployment or Phase 1G work was performed.

### Phase 1F verification in this workspace

Clean offline npm ci installed 524 packages. TypeScript, ESLint and the production build passed. Vitest passed all 48 tests across eight files, including 11 new Phase 1F tests and 37 previous cases. Edge Playwright passed 11, skipped four, and reported zero failures on the final run. An earlier browser invocation failed at launch because the stripped process environment omitted the Edge installation path. The corrected run used the existing Edge installation and a separately started production server. The skipped collaboration, IDE, messaging and Phase 1F cases require Clerk storage states and a test PostgreSQL database. Collaboration cases also need a running realtime service. Live Blob operations were not tested.

## Phase 1G completion audit

| Area | Status | Evidence and remaining work |
| --- | --- | --- |
| Durable notification generation, reads, preferences and stale links | Implemented and tested | Incremental schema, event transactions, recipient-specific queries, deduplicated reminders, project muting and denied stale resource opens exercise real database paths. |
| Realtime notification delivery and notification UI | Implemented but external integration testing blocked | Local WebSocket tests verify reconnection, token expiry and disabled-account revocation. Clerk multi-user views, foreground desktop notifications, mobile layouts and hosted WS recovery need live testing. |
| Notification event coverage and reminders | Partially implemented | Group mentions, direct messaging, replies, project/task changes, deadlines, contributions, security alerts and announced events generate records. Invite acceptance is recorded. A recipient-bound invitation delivery workflow and more advanced grouping remain open. No hosted scheduler was created. |
| Platform roles, quarantine, user lifecycle and audit | Implemented and tested | Fixture identities verify server-only bootstrap, rejected escalation, protected super accounts, suspend/restore, quarantined ownership recovery and separate audit records. Distributed revocation needs live integration. |
| Administration dashboard and platform statistics | Implemented but external integration testing blocked | Authorized aggregation and signed-out browser scope are verified. Clerk-signed browser navigation, user management and deployed readiness metrics require live validation. Historical registration dates are unavailable for previous records. |
| Reports and moderation | Partially implemented | Project, profile, attachment and message reporting use authorized targets. Administrative test fixture protects private evidence and audits evidence access and resolution. Follow-up requests, assignment to other moderators, dedicated escalation, and inspecting narrowly scoped project content are pending. |
| Platform announcements | Implemented but external integration testing blocked | The administration controls persist drafts, publication and archive state; the notification page lists active records. Bounded fan-out uses the reminder CLI. Credentialed browser tests remain pending. |
| Storage and bounded maintenance | Partially implemented | Dry-run, retention, reference-aware orphan metadata staging and retries are backed by real transactions; staged objects are protected if referenced. Live private SDK testing, full provider inventory comparison, missing-object detection and aging policy configuration remain pending. |
| Account deletion and ownership safeguards | Implemented but external integration testing blocked | Explicit confirmation, recent factor verification, disabled pending state, idempotent tombstones, ownership proof and quarantine recovery are implemented. Clerk deletion and webhook lifecycle require a disposable account. |
| Security hardening and operations | Partially implemented | Added centralized quarantine, administrative/server rate checks, signed-out route checks, readiness endpoints, audited evidence, browser headers and bounded CLI jobs. Full CSP, comprehensive distributed request limits, central quota management, fleet-wide error telemetry and production load validation are outstanding. |
| Duplicate Yjs warning | Implemented and tested | npm resolves Yjs 13.6.33 once. The new server external resolution eliminates the previous production build warning. Local editor/transport and snapshot regressions pass. Authenticated split editor and offline recovery are still external checks. |

The [outstanding requirements register](outstanding-requirements.md) consolidates Phase 1A–1G gaps and live verification dependencies. Phase 1G and the original Phase 1 are neither implementation-complete nor verification-complete. No Phase 2 work or hosted deployment was performed.

### Phase 1G verification in this workspace

Clean offline npm ci installed 524 packages. Typecheck, ESLint and the production build passed. The build emitted no duplicate-Yjs warning. Vitest passed 58 tests across nine files, including all 48 prior tests and ten new Phase 1G cases. The final Edge run passed twelve, skipped five, and reported zero failures. The skipped cases cover signed-in collaboration, IDE, messaging, Phase 1F project work and administration. They require Clerk browser states, test PostgreSQL and realtime where applicable. No live Blob operation or Clerk account deletion was performed.

## Phase 2A completion audit

| Area | Status | Evidence and remaining work |
| --- | --- | --- |
| Official Gemini SDK, provider configuration and accounting | Implemented and tested | Fixture coverage exercises missing credentials, disabled AI, explicit confirmation, exhaustion mapping, streaming, local cancellation and recorded token fields. The SDK builds with no credentials. Live model and provider usage remain external checks. |
| Assistant interface, editor entry points and private history | Implemented but external integration testing blocked | Signed-out routes are protected. The production build includes the full page, resizable workspace panel, Monaco and palette actions, execution diagnostics, stop/retry and paginated history. Authenticated interaction and responsive workspace coexistence require live browser QA. |
| Project context, redaction and prompt isolation | Implemented and tested | Local cases cover approved bounded context, sensitive paths, secret redaction, untrusted source separation, exact outgoing review, cross-project rejection, inactive users and quarantine. Secret detection remains heuristic. |
| Safe code application | Implemented but external integration testing blocked | The revision guard tests viewer rejection, stale versions and conflicting selection. Monaco diff and explicit acceptance use the normal editor binding. Verify live collaborative insertion and replacement, including a concurrent edit. |
| Structured viva and saved question bank | Implemented and tested | Contract scenarios cover category and difficulty, response validation, references, ownership, private persisted questions, favorites, revision state and notes. Live generation and authenticated question-bank UI remain external checks. |
| Mock viva and private performance dashboard | Partially implemented | Fixtures verify feedback, session creation, pause/resume, skip, completion, privacy and deletion. The optional time reminder is based on wall time since creation. Paused time is included. Signed-in feedback generation depends on a working provider. |
| AI administration and privacy controls | Implemented and tested | Integration tests cover authorized aggregate reads, audited policy changes, key non-disclosure and in-flight history clearing. The outgoing-review requirement is fixed for every send. A user setting to bypass it is not available. |
| Data lifecycle and provider privacy | Partially implemented | Users can delete conversation and practice data. Confirmed account deletion removes AI history. Provider retention depends on Google terms. The usage ledger has no automatic retention job. |

Clean offline npm ci installed 558 packages from the updated lockfile. TypeScript, ESLint and the production build passed. Vitest passed all 70 tests, including the 58 prior cases and 12 new Phase 2A cases. The final Edge production run passed 13, skipped six and reported zero failures. The skipped cases were credential-gated collaboration, IDE, messaging, platform administration, Phase 1F project work and Phase 2A Gemini. No live Gemini requests were made. The build emitted no duplicate-Yjs warning.

Phase 2A is implementation-incomplete and verification-incomplete. The [outstanding requirements register](outstanding-requirements.md) retains the Phase 1 gaps and lists the Phase 2A verification work. No Phase 2B features or hosted deployments were performed.

## Phase 2B completion audit

| Area | Status | Evidence and remaining work |
| --- | --- | --- |
| Review workflow, permissions and immutable revisions | Implemented and tested | PGlite fixtures verify draft privacy, reviewer authorization, recorded decisions, unsafe selection rejection, source changes after approval, archive and snapshot comparison. Reopening does not change reviewed bytes. |
| Inline discussions, task links, mentions and notifications | Implemented and tested | Fixtures verify anchored comments, replies, edit ownership, resolution, linked tasks, safe cross-project reads and notice navigation. Marks and keyboard interactions still need signed-in browser review. |
| Monaco review comparison and suggestion application | Implemented but external integration testing blocked | The server verifies a stored same-generation replacement; local Yjs tests cover shifted and detached anchors. Credentialed Monaco insert/apply, two-account races, and reconnection remain unverified. |
| Review precision and dashboard | Partially implemented | Reviews support whole-line ranges, filters, pages and immutable base/target comparisons. Arbitrary replay-pair comparison, character-level ranges and consensus approval are outstanding. |
| Replay recording, accuracy, retention and isolation | Implemented and tested | Fixtures verify saved checkpoint accuracy, duplicate elimination, bounded retention, snapshot reads, cross-project denial and preservation of active and snapshot data. Only available checkpoints are displayed. |
| Replay player and filtering | Partially implemented | A read-only Monaco viewer supports timeline navigation, speed and supported metadata filters. Exact contributor attribution is unavailable. Monaco teardown and browser interaction require credentialed coverage. |
| Debugging sessions, diagnostics, annotations and tasks | Implemented and tested | Fixtures verify invitation scope, joined posting, explicit consent, file isolation, redaction, revision bookmarks, task links and evidence-backed participant-reported resolution. |
| Browser execution sharing and private AI debugging | Implemented but external integration testing blocked | The build includes explicit selected output review and AI context review. Browser runtime regressions passed. Real signed-in execution capture sharing and live Gemini analysis still require integration verification. |
| Advanced instrumentation and historical execution | Not implemented | Shared outputs and bookmarks are inert. Running a historical revision from a debugging session, executable breakpoints, runtime stepping and variable inspection are unavailable. |
| Real-time synchronization and operational checks | Implemented and tested | A loopback project WebSocket announces a committed debugging event. Existing authorization and periodic rechecks remain active. Production capacity and two-account credentialed live behavior remain pending. |

Clean offline npm ci installed 558 packages. TypeScript, ESLint and the production build passed, with no build warnings. Vitest passed all 81 tests across 11 files, including 70 prior cases and 11 new Phase 2B cases. An earlier integration run exposed missing fixture database injection in the project event socket. The corrected loopback test passed in the final run. The final Edge build run passed 14, skipped seven and reported zero failures. Skipped signed-in cases require Clerk sessions, PostgreSQL, and realtime where applicable. The live Gemini case also requires a configured provider and opt-in flag.

Phase 2B is implementation-incomplete and verification-incomplete. The [outstanding requirements register](outstanding-requirements.md) retains Phase 1 and Phase 2A gaps and lists the Phase 2B integration and functionality gaps. No Phase 2C work or hosted deployment was performed.

## Phase 2C academic reports and submissions

- **Implemented and tested**. Optional academic fields and ID consent, authorized bounded report aggregation, immutable creator-only generated datasets, PDF/CSV/JSON download, Markdown templates linked to collaborative files, secure submission draft and generation flow, snapshot source, sensitive-path exclusion, validation and package manifest hashes.
- **Implemented but external integration testing blocked**. Signed-in academic screens and two-account Yjs workflow in production, deployment migration, live private Blob retention and explicit provider-backed AI documentation drafting.
- **Partially implemented**. Technical authoring and template editing, safe Markdown preview, student identifier export, report customization, task/review and progress metrics, export retention and package validation. See the outstanding register for exact gaps.
- **Not implemented**. Approved private artifact sharing, complete historical reports anchored to a snapshot, advanced PDF visual elements, direct AI draft acceptance inside Documentation and asynchronous package generation.
- **Failed testing**. One independent extractor emitted a Bengali conjunct mapping warning. All rendered sample pages were readable on visual inspection. See the PDF guide and audit for details.

Phase 2C and the consolidated Phase 2 remain implementation-incomplete and verification-incomplete. No Phase 3 work is included.

## Phase 3A faculty, classrooms and academic evaluation

- **Implemented and tested**. Faculty approvals and revocation, separate instructor and assistant permissions, classroom enrollment and capacity, assignment policy and rubric versions, individual/team assignment links, immutable classroom attempts and receipts, read-only artifact inspection, scoped manual grading and revision, private adjustments, anchored feedback, gradebook and durable academic notifications.
- **Implemented but external integration testing blocked**. Credentialed classroom, project and administrator UI workflows, production PostgreSQL migration, project sources with private Blob binaries, and scheduled notices in the deployment.
- **Partially implemented**. Dashboard and advanced analytics, faculty monitoring, assignment requirements, team roster change workflows, reusable rubrics, academic moderation, retention and bulk exports. Details are recorded in the outstanding requirements.
- **Not implemented**. Dedicated classroom WebSocket subscriptions, institutional records handoffs, and richer starter and feedback attachments. Earlier milestones remain as documented.

Phase 3A is implementation-incomplete and verification-incomplete.

## Phase 3A requirements audit

| Brief sections | Status | Evidence and limits |
| --- | --- | --- |
| 1, 39–40 | Implemented and tested | All 90 Phase 2C and earlier tests retained. Six classroom integration cases use the complete migration chain. Edge checks exercise protected routes. |
| 2–3 | Implemented and tested | Independent faculty authorization, audited application decisions and revocation. Administrator exports require separate classroom authorization. |
| 4, 8 | Partially implemented | Faculty and student dashboards use stored classrooms and assignments. Classroom detail supplies progress and actions. Cross-classroom workload, global activity and due-date summaries remain open. |
| 5–7 | Partially implemented | Classroom metadata, capacity, hashed recipient invites, approval, removal, withdrawal, archive, restoration and scoped assistants. Co-instructors and historical enrollment browsing remain open. |
| 9–13 | Partially implemented | Scheduled releases, individual/team mode, versioned policy, requirements, team invites, owned project linking and starters. Rich attachments, project member synchronization and stronger deliverable rules remain open. |
| 14–17 | Implemented and tested | Explicit submission, identity revalidation, transactionally retained ZIP, printable receipt, late and retry checks, extension scope and saved historical rosters. |
| 18–19 | Implemented and tested | Scoped submission queue, filters, gradebook for missing work, ZIP download and bounded read-only Monaco source. Credentialed browser acceptance is pending. |
| 20–21 | Partially implemented | Current authorized links and aggregate progress. Individual evidence drill-down and debugging summaries remain open. |
| 22 | Partially implemented | Ordered immutable criterion versions and exact assignment totals. Optional weights, performance level controls and full rubric lifecycle remain open. |
| 23–25 | Implemented and tested | Validated manual marks, draft privacy, grade publication, revisions, team and private individual grading. Selected batch publication is supported. |
| 26–27 | Partially implemented | Immutable-line notes, private clarifications, gradebook pagination/filtering, CSV and grading history. Feedback attachments and small-grain rubric exports remain open. |
| 28–29 | Partially implemented | Timestamped announcements and durable preference-aware notices and reminders. Announcement attachments and additional notice categories remain open. |
| 30–32 | Partially implemented | Real per-assignment coverage, grade distributions, roster and gradebook exports and metadata-only quarantine. Bulk artifact/export jobs and institution-wide reporting remain open. |
| 33–34 | Partially implemented | Incremental schema, private contexts and retained records. Institutional retention/ownership handoff and operational migration validation remain open. |
| 35 | Not implemented | Dedicated classroom subscriptions. Existing durable notifications and Server Action refreshes cover current views. |
| 36–37 | Partially implemented | Scoped access, record integrity, formula-safe exports, bounded artifacts and indexed lookups. Live load, revocation and provider testing are pending. |
| 38 | Implemented but external integration testing blocked | Signed-out browser checks passed. Signed-in classroom workflows and accessibility review require staged accounts. |
| 41–44 | Implemented and tested | Scope restrictions preserved, guides and audit updated, complete source archive packaged and reopened. Feature completion remains qualified above. |

## Phase 3B GitHub integration

- **Implemented and tested with fixtures**. Optional GitHub App authorization, account-bound single-use state, encrypted tokens, bounded public/private previews, nested imports, stable staging, commit objects, non-force push verification, stale pull blocking, manual conflict handling, recovery checkpoints, document identity changes and signed deduplicated webhooks.
- **Implemented but external integration testing blocked**. Complete GitHub callback and token renewal, repository creation, private Blob assets, branch protection, genuine pushes and pulls, pull request creation and incoming webhooks against live services.
- **Partially implemented**. Repository browsing, branch and issue integration, PR and CodeSync work references, collaborative synchronization, provider telemetry, notices and secret safeguards. See the outstanding register for scope and evidence.
- **Not implemented**. Native Git repository clones, forced remote operations, LFS blob transfer, submodule retrieval, issue creation and full two-way task or review synchronization. Earlier milestones remain as documented.

Phase 3B is implementation-incomplete and verification-incomplete.

## Phase 3B requirements audit

| Brief sections | Status | Evidence and limits |
| --- | --- | --- |
| 1 | Implemented and tested | All 307 starting archive paths matched the extracted Phase 3A source. Prior Vitest and browser coverage was retained. |
| 2–4 | Partially implemented | GitHub App user authorization, callback PKCE, expiring encrypted tokens and user-side disconnection. Application private keys and installation-token minting are outside the chosen user-to-server flow. Login and token refresh need a live acceptance check. |
| 5–9 | Partially implemented | Confirmed bounded repository and revision previews, public/private import, nested paths, source tracking and Blob support. Full preflight scanning and cross-page search remain open. |
| 10–12 | Partially implemented | Provider repository creation and initialized-branch linking with private defaults and explicit confirmation. Empty repository bootstrapping and GitHub delegation for collaborators remain open. |
| 13–17 | Partially implemented | Owner source control, Git blob fingerprints, staged bytes, Monaco comparisons and one Git Database commit. Rename inference and native Git lifecycle remain open. |
| 18–21 | Implemented and tested with fixtures | Non-force head verification, stale protection, protected rejection, three-way conflict handling, manual changes, explicit binary choices and left-behind local changes. Shared destructive pull is deliberately blocked. |
| 22–26 | Partially implemented | Provider branches, commit details, PR read/create, reviews and issues, and verified work references. Issue creation and broader work surface integration remain open. |
| 27 | Partially implemented | Signed bounded delivery, replay protection, remote hint and authorization revocation. Some provider event types currently produce only deduplication metadata. |
| 28–29 | Partially implemented | Locks, safer document identity transitions, recovery snapshots and base metadata. All-client flush and realtime collaboration notices need further work. |
| 30–32 | Implemented and tested with fixtures | Separate project source boundary, server-only credentials and staged content protection. Heuristic secret checking and live access revocation have documented limits. |
| 33–35 | Partially implemented | Bounded lists/objects, per-request timeouts, durable project notifications and administrative aggregates. Retry-after telemetry and richer quota controls remain open. |
| 36–38 | Partially implemented | Incremental migrations, scoped operation guards and responsive controls. Signed-in accessibility and external service testing remain open. |
| 39–40 | Implemented and tested locally | Isolated provider and database fixtures plus the full regression suite. GitHub external work is deferred to Phase 4B. |
| 41–44 | Implemented and tested locally | Scope, guides, audit and complete source archive. Phase 3B remains implementation-incomplete and verification-incomplete. |

## Phase 3C and consolidated Phase 3 audit

| Brief areas | Status | Evidence |
| --- | --- | --- |
| Preserve earlier features and quality checks (1, 39–42, 45) | Implemented and tested | Existing regression tests and final release archive, with setup, audit and remediation guides. |
| Registry and browser execution (2–4, 9, 11–14, 17, 29, 32, 35, 37) | Implemented and tested | Actual programs in Edge for relative JavaScript, TypeScript and Python, plus SQLite aggregate, isolation and cancellation. HTML/CSS retains isolated preview. |
| C, C++, Java, PHP, Rust, Go; compiler service and jobs (5–8, 10, 25–28) | Not implemented | Editing-only with no remote job capability or deployment setup. A safe sandbox host remains a dependency. |
| Presets, panel, private tests, history and diagnostics (15–16, 18–23, 33, 36) | Partially implemented | Bounded device-local cases and presets, session runtime history, diagnostics and explicit sharing. Shared controls and complete diagnostic position coverage are outstanding. |
| Website preview and runtime administration (24, 30) | Partially implemented | Local HTML page selection, existing responsive preview and admin runtime registry. Linked-page navigation and binary asset support and centralized metrics are open. |
| Academic runtime integration (31) | Partially implemented | Assignment runtime recommendation and ordinary student project execution. Evidence-only faculty runs and public example tests remain open. |
| Security and deployment acceptance (34, 38) | Partially implemented | Edge fixtures cover timeout/cancellation paths, network and storage restrictions, SQL state isolation, flooding, invalid source and runtime exceptions. Browser memory-wide enforcement and staging verification remain open. |
| Consolidated Phase 3 audit and Phase 4A plan (43–44) | Implemented and tested | Phase 3A, 3B and 3C are assessed in their own sections and the register preserves earlier items. |

Phase 3A, Phase 3B and Phase 3C remain implementation-incomplete and verification-incomplete. The consolidated Phase 3 is also implementation-incomplete and verification-incomplete.

## Phase 4A implementation status

Phase 4A retained and reassessed all 73 prior register items. The published audit distinguishes closed implementation from remaining feature gaps, credentialed checks and unsupported hosted Git behavior. Public release remains gated. The source and runbook support preparing isolated Phase 4B staging. See [completion audit](phase-4a-completion-audit.md).


## Phase 5A

Phase 5A implemented defensive shared source guards, realtime bounds, dependency updates, and public mobile and keyboard improvements. The [production readiness assessment](production-readiness.md) and [regression report](phase-5a-regression-results.md) record verified behavior and release blockers.
