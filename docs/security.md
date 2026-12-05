# Security

Clerk authenticates web requests and signs session tokens checked by the collaboration process. Project roles and file identities are resolved in PostgreSQL. Writes use validated schemas and parameterized queries. Event and editor connections enforce an explicit origin list. Invitations are one-use, expire and are stored as hashes. ZIP exports only contain authorized project files and are served as attachments with private cache controls.

Basic fixed quotas cap owned projects, members, active invitations, files, tasks, message frequency, document state size and ZIP export size. Yjs awareness identity comes from authenticated project connections. Downloads contain saved text. Soft-deleted documents are excluded from reads and updates, and restores allocate a fresh collaboration identity. Binary uploads use a private Blob store and bounded signature checks.

Live WebSocket payload and resource abuse testing, privacy review of browser caches, attachment controls, project and account recovery, moderation, configurable limits and broader access-control testing are release gates. No hosted service has been provisioned by this project.

Project owners can revoke invitations and change editor/viewer roles. Idle document subscriptions can remain connected until the next five-second recheck. Active-session revocation testing, cross-tab cache behavior and live storage integration remain review items.

Browser execution uses an opaque-origin frame and a worker with network access denied by CSP. Preview markup is filtered and JavaScript communicates through a text and click bridge. The frame cannot make privileged application requests on the student’s behalf. Browser memory remains subject to process limits. Cross-browser isolation and deployment header configurations remain review items. See code-execution.md.

Phase 1B validates archive paths, headers, sizes, actual decompression and CRC before import. Private Blob downloads are authorized by project membership. Awareness identity fields come from authenticated server records. Browser cache invalidation is best effort. See collaboration.md and storage.md for remaining gaps.

Phase 1D authenticates each messaging scope, treats message markup and snippets as inert, and checks both directions of a direct block. Attachment access is tied to current membership and message visibility. Reports are limited to stored records. No conferencing features or end-to-end encryption were added. See messaging.md for verification limits and retention.

Phase 1E owner operations lock the project row before checking ownership. Archived source and task writes are rejected on the server, including collaboration persistence. Project search and duplication require authorization and bounded snapshots. No project becomes public through these operations. See project-management.md and ide.md for limits.

## Phase 1F authorization

Reads require current project membership. Viewers cannot make project mutations. Editors can operate the task board, maintain their own self-reported records, and create snapshots. Owners control snapshot deletion and restore. Archived projects permit inspection and download. External provider keys stay server-side. Task and contribution text renders without HTML. Historical and task binaries stream as private downloads.

Restore checks the retained binary before mutation, keeps the recovery checkpoint in the same database transaction and assigns fresh collaboration IDs. Browser queues are scoped to the old document ID. The server rechecks that IDs and permissions remain valid. The signed-in offline reconnection scenario still needs a live credentialed browser run.

A historical snapshot and a task attachment keep the binary metadata referenced and prevent ordinary Trash purge from removing its object. Provider deletion follows committed metadata retirement. Cleanup failures still require operator reconciliation. Snapshot restore depends on the private provider and cannot recover externally removed objects.

## Phase 1G security policies

Account suspension is enforced through the existing disabled-account gates, and project quarantine is part of the central membership predicate. Document writes recheck quarantine before sync and persistence. Private resource navigation checks authorization again. Staff management and evidence actions require a fresh server-side role decision. The administration UI cannot change the trusted bootstrap IDs. See the [security audit](security-audit.md) for verified changes, design limits and outstanding integration.

## Phase 2A provider security

Gemini receives no application tools or credentials. A user reviews a redacted payload, and the server checks active account, current membership, size limits and ownership before sending. Clear-history and account deletion remove private AI records. The [AI security documentation](ai-security.md) explains local deletion, provider handling and retained usage metadata.

## Phase 2B reviews and historical source

New read and write paths recheck project membership. Viewers remain read-only, archived projects reject mutations, and suspended accounts or quarantined projects cannot access collaboration resources. Reviews capture stable bytes and recheck the live Yjs generation before accepting a collaborator-approved replacement. Supplied comments, diagnostics, and code are displayed as inert text.

Invited project members are the only readers of private debugging context. Contribution records expose a generic action label, and only invited readers receive session links. Replay has no write operation. Credential-like paths are excluded from future live recording and review selection. Snapshot replay continues to follow existing project snapshot authorization. Do not depend on automatic redaction to find every secret.

## Academic and submission boundaries

Report and submission histories and downloads require current project membership and matching record creator. Academic identifiers require member consent and an explicit report option. Revoking consent affects future reports. Report inputs and archive entries are bounded. The package excludes common secret paths, checks textual entries for likely secrets, validates archive paths and blocks reports that include invited debugging sessions. CSV prefixes formula cells. Markdown preview uses inert React text. PDFKit renders only supplied text with packaged fonts. POST generation requires a matching Origin. Review intended recipients and inspect files and metadata before distributing downloaded artifacts. See [submission validation](submission-validation.md).

## Classroom evaluation and artifacts

Every classroom operation checks the active account and classroom relationship. Faculty approval is necessary for ownership privileges and does not bypass project access rules. Assistants receive explicit scopes. Only the instructor can publish or revise grades and grant individual adjustments. Ordinary administrators can inspect application and classroom metadata and quarantine access. Inspecting actual artifacts requires an independent classroom relationship.

Use a cryptographically generated classroom invite, verify recipient constraints and record enrollment approval under the classroom lock. Submission checks the assignment window, attempt cap, recorded team roster, project ownership and the last validated package identity. Exports and the submission viewer use scoped private authorization and bounded files. CSV protects text cells from formulas. Feedback is rendered as text and line anchors are checked against submitted bytes. See [academic privacy](academic-privacy.md).

## GitHub boundary

The authorizing CodeSync user and installed GitHub App must both have access. The project owner cannot impersonate another user's GitHub authorization. Server-only encryption, PKCE, bounded paths and endpoint selection, content heuristics, signature verification, and non-force pushes are independent controls. Source replacement preserves prior saved bytes and declines destructive writes to projects with additional editors. See [GitHub security](github-security.md).

## Phase 3C runtime audit

Opaque iframes and CSP govern executable JS, Python, SQLite and preview. The runtime bridge checks origin and frame, blocks worker-level direct messaging and child workers, validates SQL results, and discards obsolete callbacks. The app enforces bounded inputs, output, time and source paths. Browser memory exhaustion remains a risk. See [execution security](execution-security.md).

## Remediation controls

Browser workspace hydration is bound to current identity and old device-local keys are removed on identity changes and focus. IndexedDB deletion can wait for open database connections. Report grants require a current active project member and owner-created eligible report, expire after seven days, and are checked at download time. Downloaded copies remain with recipients. The GitHub pause blocks new provider operations and leaves authorization revocation active. Retention jobs remove old AI usage and expired OAuth state in bounded batches.


Phase 4B moved live document authorization into the incoming sync path. The server checks the active account, current membership role, live document ID and project state before processing a sync frame. The periodic check remains for idle connections. An in-flight frame and a concurrent membership transition do not share a transactional boundary. The change does not constitute an all-client save barrier.
