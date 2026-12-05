# Web API

- `POST /api/clerk` verifies the Clerk webhook signature and applies deletion events with an upsert. Verify Clerk instance and signing-secret configuration before enabling delivery.
- `GET /api/projects/{project}/export` checks membership and exports persisted text files up to a 10 MiB uncompressed text limit. A recent edit can take several seconds to reach the export.
- Next.js server actions create projects, mutate files and tasks, issue and accept invitations, remove members, and send project messages. These are framework transport endpoints for the built-in UI.
- `/invite/{token}` gets the recipient to sign in, then requires a separate acceptance action. Tokens are random, hashed in storage and expire after one day.

The project file download at GET /api/projects/{project}/files/{file} returns an authorized attachment from persisted Yjs state. Trash is excluded. Workspace actions accept UTF-8 text uploads up to 128 KiB, duplicate saved content and restore to an unused path. Owner actions revoke pending invitations and change editor/viewer roles.

POST /api/projects/{project}/assets accepts a bounded binary body and path query. POST /api/projects/{project}/import imports into an existing project, and POST /api/projects/import creates a new project from a ZIP. preview=1 inspects entries. Import accepts conflict=skip|rename|replace and textOnly=1. ZIP export supports folder={folderId}, and active source previews use text=1. File downloads support preview=1 for validated image types.

Messaging uses authenticated GET and POST /api/messaging. GET supports inbox, info, profile, discovery and conversation history with before/after sequence cursors, search, pins and attachments. POST accepts validated message, request, privacy and conversation commands. /api/messaging/attachments stages private uploads, authorizes downloads and deletes unsent attachments. Blob URLs stay server-side.

GET /api/projects/{project}/search returns an authenticated snapshot of saved active text. Use names=1 for a filename-only snapshot. Regex execution stays in a disposable browser worker. Project metadata, preferences and owner lifecycle actions use authenticated server actions rather than new public mutation routes.

## Phase 1F project work

Project tasks, contributions, and history use authenticated Next.js server actions. Project membership and resource scope are checked inside the same transaction as the read or update. Task writes and contribution mutations require editor or owner access and an active project. Historical restore and snapshot deletion require the owner.

- GET /api/projects/{project}/history-download?snapshot={id} downloads the saved tree as a ZIP. Add entry={id} for one historical file. Only members can read retained data.
- POST /api/projects/{project}/task-assets?task={id}&name={filename} uploads a bounded raw body from the same origin. GET /api/projects/{project}/task-assets?task={id}&attachment={id} downloads the private object.
- The authorized /events WebSocket sends the existing small refresh notification after a committed activity change. The task client reloads the scoped board, with periodic visible-tab refresh as a fallback.

## Phase 1G platform surfaces

- GET /api/health provides only a readiness status with HTTP 200 or 503. The realtime service exposes GET /health with the same contract.
- WebSocket /notifications uses the existing trusted web origin list and a Clerk token in the first text frame. The authenticated server sends a badge and revision for the token subject. The client never supplies a recipient ID.
- /notifications and /notifications/settings use authenticated actions. Mutations affect only the session recipient. Opening a notification rechecks current project, task or conversation access.
- /admin uses server-side platform role checks. Reports are available to moderators, and aggregate private platform metadata requires administrators. Evidence requests are separate and audited.
- /settings/delete uses exact confirmation and recent Clerk verification. /api/clerk processes signed deletion webhooks idempotently.

## Phase 2A routes

- POST /api/ai accepts same-origin authenticated requests with a nonce and reviewed payload digest. It speaks newline-delimited JSON with delta, result and error events. Midstream failures include a safe status in the event. There is no automatic retry. Cancellation uses the request or stream abort signal.
- /ai, /ai/settings and /viva require an authenticated account. Project-scoped reads require membership and private records require ownership.
- /admin/ai requires an administrator. It reports aggregate usage and applies audited restrictions and reduced limits.

## Phase 2B project routes

- /projects/{project}/reviews lists scoped reviews and accepts review and thread query references. Drafts are restricted to their author and the project owner.
- /projects/{project}/replay lists paginated checkpoint metadata. Frame reads recheck project membership and that the frame belongs to the project.
- /projects/{project}/debugging shows only sessions that invited the current member. Shared output requires an explicit submission and stays in the session.
- Existing /events WebSocket connections announce committed collaboration revisions. The payload carries no review text or debug output. A fresh authorized client read retrieves the applicable records.

## Academic exports

- `GET /api/projects/{project}/academic?id={record}&format=pdf|csv|json` returns an attachment from the caller's generated report.
- `GET /api/projects/{project}/academic?id={record}&format=zip` streams the caller's retained private submission archive.
- `POST /api/projects/{project}/academic` accepts a same-origin JSON body containing a prepared submission `id`. It returns an attachment and records its manifest and validation result. A stale validation returns 409. A viewer cannot generate a submission.

Successful downloads use private no-store caching and fixed filenames. Academic editing, previews and validation use project-scoped Server Actions. The download routes do not take external URLs or storage keys.

## Classroom downloads and server actions

- `GET /api/classrooms/{classroom}?format=zip&id={attempt}` streams an authorized retained artifact.
- `GET /api/classrooms/{classroom}?format=grades` returns an instructor-only gradebook CSV. Optional `q`, `assignment` and `sort` inputs match the gradebook filters.
- `GET /api/classrooms/{classroom}?format=roster` returns an instructor-only roster CSV.

Responses use fixed attachment names and private no-store headers. Classroom writes use authenticated, validated Next Server Actions with framework origin protection. Official submission requests use a client request UUID for idempotency and a server-generated attempt UUID and timestamp. Receipt and source inspection are authorized web pages.

## GitHub endpoints

- `POST /api/github/connect` starts an authenticated same-origin GitHub App authorization.
- `GET /api/github/callback` consumes the short-lived state bound to the initiating account.
- `POST /api/github/webhook` checks the bounded body, GitHub HMAC signature and delivery ID before processing a known event.

Repository inspection, staging, commits, synchronization, GitHub branch operations, pull requests and references are server actions. They use current CodeSync and GitHub authorization. Provider errors are summarized without raw response bodies. A prepared commit can exist before the remote branch has changed.

## Runtime interface

Phase 3C introduces no execution API. Project sources reuse the existing authorized text export. The worker message interface supports running, completed/failed, output, truncation and bounded SQLite tables. Debugging can receive deliberately shared SQLite errors after the existing authorization and review flow.

## Remediation endpoints

Existing report PDF, JSON and CSV downloads accept an eligible recipient grant in addition to creator authorization. ZIP access stays creator-only. The owner changes grants using a project-scoped Server Action. Authorized administrators use a reasoned Server Action to pause GitHub provider operations.
