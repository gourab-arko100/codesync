# Consolidated Phase 1 outstanding requirements

The milestone evidence and earlier wording remain in [status](status.md). This register distinguishes incomplete functionality from credential-gated validation.

| ID | Phase | Status | Missing functionality or validation | Security and dependencies | Remediation and priority |
| --- | --- | --- | --- | --- | --- |
| A-01 | 1A | Implemented but external integration testing blocked | Verify Clerk email, configured OAuth providers, verified webhook and session lifetime against staging. | Clerk provider and browser states. | Configure staging identity flows. High. |
| A-02 | 1A | Partially implemented | Release-grade performance and hosting readiness remain untested. Public project publishing is outside Phase 1G. | Rate limits, recovery plans and hosted performance. | Run isolated staging capacity tests before release. High. |
| B-01 | 1B | Implemented but external integration testing blocked | Verify private binary upload, download, signatures, quotas, owner purge, ZIP import/export and retained asset round trips with real credentials. | Private Blob, PostgreSQL, Clerk. | Run the staged asset lifecycle tests. High. |
| B-02 | 1B | Partially implemented | Independent tabs and offline clients have no coordinated flush barrier. Offline restart, cross-tab recovery and revocation still need browser acceptance. | Local cache isolation and effective permission revocation. | Test offline transitions and tighten device-level cleanup. High. |
| B-03 | 1B | Implemented but external integration testing blocked | Release-grade authenticated WebSocket load and latency profiles remain outstanding. | Hosted realtime and database pool. | Use bounded authenticated probes and staging load tests. High. |
| C-01 | 1C | Partially implemented | Preview supports a limited DOM bridge. Arbitrary DOM APIs, external networking, npm packages and unbundled Python packages are unavailable within the current isolation design. | Sandbox capability and CSP boundaries. | Evaluate supported APIs without relaxing isolation. Medium. |
| C-02 | 1C | Implemented but external integration testing blocked | External navigation remains blocked by preview policy. Linked project images, fonts and broader DOM compatibility are open. | Deployed headers and bundled assets. | Run browser tests against staging. High. |
| D-01 | 1D | Partially implemented | Richer Markdown and live multi-account acceptance remain open. | Safe rendering and realtime message revisions. | Paginate/reconcile revisions and retain inert markup. Medium. |
| D-02 | 1D | Implemented but external integration testing blocked | Verify direct messaging consent, inbox, workspace chat, presence, signed-in developer sharing, mobile QA and live private attachments. Office formats remain unsupported. | Clerk, PostgreSQL, realtime and Blob. | Run two-account and attachment lifecycle suites. High. |
| E-01 | 1E | Implemented but external integration testing blocked | Verify editor tab and split view restoration, remote cursors, preferences, project UI actions, and binary duplication. | Live collaboration and Blob. | Run authenticated browser suite and provider fixtures. High. |
| E-02 | 1E | Partially implemented | Project-wide replacement, remappable shortcuts and arbitrary stack-trace diagnostics are missing. Search cancellation still needs authenticated UI coverage. | Refactor safety and persisted input. | Add scoped implementations and browser coverage. Medium. |
| E-03 | 1E | Partially implemented | Phase 1G adds guarded self-service deletion. Individually owned projects require manual removal and ownership transfer stays explicit. Provider retry and out-of-band ownership recovery need validation. | Clerk deletion, owner protection and disabled identities. | Test on disposable users and add audited ownership recovery. High. |
| F-01 | 1F | Implemented but external integration testing blocked | Verify Kanban drag-and-drop, accessibility, Monaco/task links, chat sharing and task attachments on signed-in browsers. | Clerk, realtime and private Blob. | Run authenticated workflows and accessibility review. High. |
| F-02 | 1F | Partially implemented | Direct supporting uploads for manual contributions, documentation classification, historical roles and retention job are pending. Editing signals are approximate. | Contribution privacy and metric accuracy. | Keep transparent labels and implement scoped attachments/retention. Medium. |
| F-03 | 1F | Implemented but external integration testing blocked | Folder groups retain the separate restore flow. Verify Blob restore and stale offline reconnect against staging. | Blob integrity and document identity isolation. | Run concurrent restores against staging. High. |
| G-01 | 1G | Partially implemented | Target-addressed invitation delivery is absent. Notification grouping is category filtering, and desktop delivery requires an open tab. | Recipient privacy and bounded fan-out. | Add recipient-bound invitation lifecycle and expand grouping. Medium. |
| G-02 | 1G | Implemented but external integration testing blocked | Verify notification delivery, desktop permission, read states across tabs, deadlines and suspension revocation with real Clerk and both services. | Realtime identity and token refresh. | Run authenticated multi-user browser and load coverage. High. |
| G-03 | 1G | Partially implemented | Moderation lacks requester follow-up, explicit escalation and assignment to other moderators. Project evidence access remains metadata-only. | Scoped and audited evidence. | Add explicit audited action types and purpose-limited review. High. |
| G-04 | 1G | Partially implemented | Global quota administration, other distributed abuse controls, provider inventory and hosted telemetry remain open. | Provider credentials, rate limits and production observability. | Add staged provider inventory, quota policies and security telemetry. High. |
| G-05 | 1G | Implemented but external integration testing blocked | Verify provider deletion, recent-session enforcement, webhooks and live reference-aware cleanup. | Outbox recovery and account ownership. | Use disposable test identities and private Blob files. High. |

Phase 1A–1G source is usable for continued development. Known functionality gaps and external verification prevent declaring the original Phase 1 complete.

## Phase 2A outstanding requirements

| ID | Status | Gap or validation requirement | Dependencies and priority |
| --- | --- | --- | --- |
| AI-01 | Implemented but external integration testing blocked | Live Gemini streaming, structured question generation, answer feedback, quota responses and cancellation. | Google AI Studio credentials, selected model, disposable Clerk identity and PostgreSQL. High. |
| AI-02 | Implemented but external integration testing blocked | Signed-in Monaco insertion and replacement, split-editor targeting, actual two-account stale edit and mobile panel coexistence. | Clerk, PostgreSQL and realtime. High. |
| AI-03 | Partially implemented | Secret redaction is heuristic. Exact local preview and role checks are implemented. Account-specific provider retention and enterprise privacy guarantees require operational verification. | Current Gemini service and terms. High. |
| AI-04 | Partially implemented | The optional mock timer shows elapsed wall time since session start. Paused time remains part of that reminder. The dashboard shows saved totals, activity and practiced categories. Longitudinal grading and automatic academic reporting are outside scope. | A durable paused-time clock would require a session schema change. Medium. |
| AI-05 | Partially implemented | Administrative controls cover request limits, a kill switch and per-account restrictions. Historical quota records and provider token counts have no configurable retention job or provider cost reconciliation. | Secure retention policy and provider integration. Medium. |
| AI-06 | Implemented but external integration testing blocked | Signed-in privacy settings, private history deletion, question bank actions and mock viva controls require full credentialed browser review. | Clerk, PostgreSQL and opt-in Gemini. High. |

## Phase 2B outstanding requirements

| ID | Status | Outstanding work | Dependencies and priority |
| --- | --- | --- | --- |
| REV-01 | Implemented but external integration testing blocked | Verify two-account Monaco gutter movement, attachment loss on edit or restore, inline discussions, and collaborative suggestion application in the signed-in workspace. | Clerk, PostgreSQL and realtime. High. |
| REV-02 | Partially implemented | Anchors cover whole lines. Independent per-reviewer votes and automatic consensus rules are unavailable. One eligible reviewer decision moves status, while prior decisions stay in history. | More granular range UI and configurable approval rules. Medium. |
| REV-03 | Partially implemented | A comparison cannot yet create a formal review with retained checkpoint references. | Explicit replay-to-review selection and retention policy. Medium. |
| REPLAY-01 | Partially implemented | Replay uses observed checkpoints. Pre-Phase 2B editing history is limited to retained snapshots, and checkpoint attribution and exact edit playback are unavailable. | Reliable attribution would require an independently qualified recording model. Medium. |
| REPLAY-02 | Implemented but external integration testing blocked | Verify real persisted checkpoints, archived-project access, read-only Monaco teardown, retention load and stale offline reconnection on staging. | Clerk, PostgreSQL and realtime. High. |
| DBG-01 | Implemented but external integration testing blocked | Verify invitations, joined posting, real execution sharing, project sockets, bookmark decorations and private AI-assisted debugging with two signed-in accounts. | Clerk, PostgreSQL, realtime and optional Gemini. High. |
| DBG-02 | Partially implemented | Users explicitly share browser results with source fingerprints. Re-running a historical shared revision from the session is unavailable. Runtime stepping, call stack inspection and real breakpoints are unsupported. | Isolated, version-specific runtime instrumentation would need separate design. Medium. |

## Phase 2 completion audit

Earlier Phase 1, Phase 2A and Phase 2B entries above remain active. Their IDs identify the original phases. Phase 2A private AI/viva and Phase 2B review/replay/debugging regression tests pass locally. Their credentialed scenarios remain blocked as recorded above. Phase 2C adds the following entries.

| ID | Original phase | Status | Missing work and external verification | Security implication, dependencies and priority |
| --- | --- | --- | --- | --- |
| ACAD-01 | 2C | Partially implemented | Current-membership aggregates and immutable generated data are covered locally. Snapshot-bound report metrics, fuller task trends, broader review breakdowns and project-wide historical team roster are open. | Version historical inputs and define denominator and attribution semantics. Medium. |
| ACAD-02 | 2C | Not implemented | Approved private report or package sharing and project-approved recipients. | Design revocable recipient grants and access audits before allowing sharing. High. |
| ACAD-03 | 2C | Partially implemented | PDF supports covers, contents lists, basic chart bars, pagination and two paper sizes. Page-numbered contents, tagged PDF, custom logos and broader script coverage remain open. | Validate untrusted images before allowing logos. Medium. |
| ACAD-04 | 2C | Implemented and tested | Shaped Bengali PDF content has correct logical ToUnicode. Exact extraction and search passed independently. | Reader-specific selection and clipboard behavior remain compatibility checks. |
| ACAD-05 | 2C | Partially implemented | Markdown files have template/category/order/preview through the project workspace. Rich Markdown, documentation-specific editor and registry recovery on file identity replacement remain open. | Keep Markdown inert and make restore identity behavior explicit. Medium. |
| ACAD-06 | 2C | Partially implemented | Existing approved-context AI Assistant and manual draft acceptance work together. Direct documentation prompts and a dedicated draft acceptance flow are open. | Preserve provider consent and require human review before edits. Gemini staging integration. Medium. |
| ACAD-07 | 2C | Partially implemented | Bounded ZIP generation with validation, source selection and hashes is covered. Automatic expiry, richer package templates, background jobs and local-only state detection are open. | Keep archives creator-only and preserve storage quotas and stale-state protections. Medium. |
| ACAD-08 | 2C | Implemented but external integration testing blocked | Verify academic settings, report UI and download, two-account documentation, live PostgreSQL migration, Blob retention and post-revocation access. Browser fixture requires signed-in state. | Use isolated Clerk accounts, PostgreSQL, realtime and private Blob with synthetic data. High. |
| ACAD-09 | 2C | Partially implemented | Date, scope, ID privacy, origin, ZIP, fingerprint and PDF tests run locally. Dedicated fixtures for detailed review thread counts, package size ceilings and documentation AI acceptance are still needed. | Expand negative tests for credentialed and isolated cases without using private data. High. |

Phase 2C is implementation-incomplete and verification-incomplete. Phase 2 overall is implementation-incomplete and verification-incomplete.

## Phase 3A outstanding requirements

The preceding Phase 1 and Phase 2 entries remain open as recorded. Phase 3A adds the following independent work.

| ID | Status | Remaining work and evidence | Dependencies and priority |
| --- | --- | --- | --- |
| CLS-01 | Partially implemented | General co-instructor delegation and academic moderation remain open. | Purpose-limited handoffs and moderation with no unrestricted grade access. High. |
| CLS-02 | Partially implemented | Individual/team mode, assignment release and deadlines, append-only policy versions, starter outlines, extension rules, required package components and file restrictions are implemented. Rich attachments, arbitrary starter files, required report categories/sections and demonstration URL validation remain open. | Private attachment quotas, explicit deliverable schemas and retention. Medium. |
| CLS-03 | Partially implemented | Teams use recipient invitations, acceptance, capacity checks and recorded instructor changes. An optional instructor approval step for student invitation acceptance and authorized project member synchronization remain open. | Separate membership grants and policy controls. Medium. |
| CLS-04 | Partially implemented | Selective bulk submission ZIP exports, additional attempt policies and large artifact offloading remain open. | Private storage and verifiable export limits. Medium. |
| CLS-05 | Partially implemented | Explicitly linked projects expose aggregate task, editing signal, contribution, code review and snapshot counts. Detailed contributor evidence, reporting filters and a privacy-preserving debugging summary remain open. | Verify project consent and keep private diagnostics out of academic reports. Medium. |
| CLS-06 | Partially implemented | Versioned integer rubric criteria, guidance, score checks, individual adjustments, revisions, selected batch publication and gradebook CSV are implemented. Rubric weights, performance level editors, rubric lifecycle controls and publish-all jobs remain open. | Define grading semantics and preserve captured marks. Medium. |
| CLS-07 | Partially implemented | Per-criterion history, attachments, rubric-result exports and office-specific moderation remain open. | Preserve recipient isolation and immutable anchors. Medium. |
| CLS-08 | Partially implemented | Durable, preference-aware in-app enrollment, assignment, team, receipt, grade, feedback, announcement and reminder notices are implemented. Submission rejection notices, extension-specific notices and classroom subscription-based realtime updates remain open. | Revalidate recipients on subscriptions and reconnect. Medium. |
| CLS-09 | Partially implemented | Gradebook, roster export, latest attempt progress, grade distributions and classroom aggregates are backed by stored records. Assignment completion trends over configurable periods and broader institution-level aggregate/storage accounting remain open. | Cap query windows, avoid sensitive small-group rollups. Medium. |
| CLS-10 | Partially implemented | Administrator recovery of stranded classrooms, former-student access policy and scheduled retirement remain open. | Operator-controlled records policy and audited handoff. High. |
| CLS-11 | Implemented but external integration testing blocked | Production Clerk and PostgreSQL migration, multi-account classroom sessions, private source binaries and scheduled maintenance need Phase 4 verification. Local tests cover authorization and canonical submission fixtures. | Configured staging services and synthetic users. High. |
| CLS-12 | Not implemented | Classroom-specific authenticated WebSocket subscriptions and durable room update events. Server Actions refresh views and reuse the notification feed. | Design permission-aware event delivery before adding subscriptions. Medium. |

Phase 3A is implementation-incomplete and verification-incomplete. The remaining earlier-phase requirements continue to apply.

## Phase 3B outstanding requirements

| ID | Status | Remaining work and evidence | Security implication, dependency and priority |
| --- | --- | --- | --- |
| GH-01 | Implemented but external integration testing blocked | Validate live Clerk-bound callback, expiring tokens, refresh rotation, selected repository installation changes, and disconnect/revoke. | Phase 4B GitHub App and Clerk fixture accounts. High. |
| GH-02 | Partially implemented | Repository pages support local filtering and sorting per provider page. Full account-wide search, GitHub Enterprise and larger authorized repository windows remain open. | Provider quota and installation authorization checks. Medium. |
| GH-03 | Partially implemented | Nested public/private import, Blob support and explicit Git path exclusions. Provider-backed binary verification and full preview-time content and asset scanning remain open. | Size-bounded fetch and private Blob credentials. High. |
| GH-04 | Partially implemented | Repository creation, confirmed options and linking work separately. New empty repository bootstrapping and automatic initial branch creation remain open. | Require explicit visibility and App permission. Medium. |
| GH-05 | Partially implemented | Stable staged bytes, actual Git blobs/trees/commits, verified non-force reference update. Exact compare-and-swap for external forced branch resets, rename tracking and larger commit batching remain open. | Provider REST limitations. High. |
| GH-06 | Partially implemented | Three-way comparison, explicit resolutions, stale checks, checkpoint and retired Yjs IDs. Pull previews identify divergent case and file/folder path collisions. Coordinated collision resolution, the all-client flush protocol and shared destructive pull remain open. | Protect pending offline shared edits. High. |
| GH-07 | Partially implemented | Branch heads, commits, PR details, issue listing and verified task/review references. Dedicated backlinks on all work surfaces, chat cards, issue creation, and full provider review/task sync remain open. | Avoid automatic publication of private feedback or broad issue write scopes. Medium. |
| GH-08 | Partially implemented | Signed, bounded, deduplicated push and authorization webhooks, preference-aware project notices and admin aggregate operation counts. Full event outcome telemetry, live collaborator notifications and a database-backed operator kill switch remain open. | Protect private repo details and avoid replay. Medium. |
| GH-09 | Implemented but external integration testing blocked | Run live repository creation, protected branch checks, private binary use, push/pull, PR operations and webhooks. Local tests instrument Octokit with synthetic responses. | GitHub App permissions, private fixtures, Blob and Phase 4B staging. High. |
| GH-10 | Not implemented | Native Git history checkout, LFS content, submodule initialization, remote branch deletion and automatic merging. | Git object lifecycle, separate execution and repository policy design. Low. |

Earlier Phase 1, Phase 2 and Phase 3A outstanding entries remain in this register. Phase 3B is implementation-incomplete and verification-incomplete.

## Phase 3C outstanding requirements

| ID | Original phase | Status | Missing work and verification | Security, dependency, remediation and priority |
| --- | --- | --- | --- | --- |
| RUN-01 | 3C | Not implemented | Execute C, C++, Java, PHP, Rust or Go. | Preserve editing-only labels pending an actually tested compiler and isolated runtime. High. |
| RUN-02 | 3C | Not implemented | Separate remote compiler infrastructure, job lifecycle and job administration. | Use isolated compute with no app secrets and validate termination and limits before exposure. Critical before any optional remote rollout. |
| RUN-03 | 3C | Partially implemented | Module lists work for project JS, TS and Python. Full type checking, virtual working-directory controls and stronger cross-file diagnostics remain open. | Keep relative allowlists and verify compiler resource bounds. Medium. |
| RUN-04 | 3C | Partially implemented | SQLite runs actual scripts, selected queries and bounded CSV. Reusable local database state and maximal resource enforcement remain open. | Keep databases isolated from Neon and cap state persistence. High. |
| RUN-05 | 3C | Partially implemented | Durable run history and signed-in hosted acceptance remain open. | Design scoped storage, retention and explicit visibility with synthetic data. Medium. |
| RUN-06 | 3C | Partially implemented | Local images, fonts and broader DOM compatibility remain open. | Preserve the opaque origin and block external resources. Medium. |
| RUN-07 | 3C | Partially implemented | Recommendations and existing explicit debugging and AI paths work. Faculty runs from frozen artifacts, example tests and dedicated failed-test AI prompts remain open. | Separate grades, confidential inputs and immutable source. Medium. |
| RUN-08 | 3C | Implemented but external integration testing blocked | Verify account-scoped workspace, authorized project source, diagnostic handoff, and assignment workflows in staged signed-in browsers. | Clerk, PostgreSQL, Yjs realtime and optional Gemini. High. |
| RUN-09 | 3C | Partially implemented | Actual Edge isolation tests, strict output bounds and admin capability registry. Browser hardware memory ceilings, wider browser suite and aggregate telemetry remain open. | Device exhaustion remains possible. Require a dedicated hosted isolation design before exposing remote jobs. High. |

The requirements from Phases 1–3B above remain active. Separate missing implementation and staging work using the [Phase 4A remediation plan](phase-4a-remediation.md). Phase 3C and Phase 3 overall are implementation-incomplete and verification-incomplete.

## Phase 4A disposition

The 73 earlier entries above preserve original wording and prior evidence. Current per-ID statuses, source/test evidence, remaining dependencies and release-blocking scope are in the [completion audit](phase-4a-completion-audit.md).

- Implemented but external integration testing blocked — 21
- Partially implemented — 46
- Implemented and tested — 1
- Failed testing — 1
- Not implemented — 3
- Explicitly unsupported with documented technical justification — 1

Phase 4A remains implementation-incomplete and verification-incomplete. See [Phase 4B integration preparation](phase-4b-integration-plan.md) and [release blockers](release-blockers.md).


## Phase 4B verification notes

- **A-01** remains external integration testing blocked. Clerk Backend API auth passed live, but login lifecycle and signed webhook acceptance require disposable browser states. Public release remains blocked.
- **B-02** remains partially implemented. Realtime now checks the current file and membership before sync. PGlite exercises downgrade, disabled account, expiry, cross-project and retired ID denial. Authenticated multi-user replay, independent-tab flushing, and offline recovery still block release.
- **B-03** remains external integration testing blocked. The actual local realtime process rejected eight malformed-auth connections. Authenticated staged load and multi-instance testing remain pending.
- **G-04** remains partially implemented. The live Blob private round-trip and read-only Neon schema and TLS checks passed. Blob application authorization, authoritative reconciliation and staged operational testing remain release-blocking.
- **ACAD-04** remains failed testing. Poppler rendered four pages and pypdf matched English but failed exact Bengali extraction. See the [verification report](phase-4b-integration-results.md).


## Phase 5A evidence

- B-02 remains partially implemented and release-blocking. Shared full/replace snapshot restore and colliding ZIP import now fail before mutation when another writer has access. Fixture tests cover unchanged document generations and safe alternatives. All-client flush, persisted acknowledgments and offline recovery remain open.
- B-03 remains externally unverified and release-blocking. Realtime now has explicit pre-authentication limits and coalesces database health probes. Local socket fixtures passed. Hosted capacity and authenticated reconnect tests are pending.
- F-03 remains externally unverified. Shared destructive restores are blocked, and verified single-writer restores and non-destructive new-path restores retain their tested behavior. Offline recovery and live Binary Blob retention acceptance remain open.
- D-01 remains partially implemented. Chat preserves the visible message when older entries load and avoids re-rendering unchanged snippets. Signed-in scrolling and hosted messaging acceptance remain pending.
- ACAD-04 remains failed testing. The four-page synthetic PDF rendered and English extracted correctly. Independent pypdf exact Bengali extraction still failed.


## Release candidate status

| Status | Baseline | Candidate |
| --- | ---: | ---: |
| Implemented and tested | 1 | 2 |
| External integration blocked | 21 | 21 |
| Partially implemented | 46 | 46 |
| Unimplemented | 3 | 3 |
| Failed testing | 1 | 0 |
| Explicitly unsupported | 1 | 1 |

- **ACAD-04** moved from Failed testing to Implemented and tested. Shaped vector text with logical ToUnicode passed exact extraction and search bounds in pypdf and pdfplumber. Poppler rendered the samples correctly.
- **B-02** remains partially implemented and release-blocking. Document-specific acknowledgments are now tied to persistence, and local Trash checks affected pending drafts. Cross-client coordination and authenticated offline recovery remain open.

## Phase 5B

The staging allowlist improves A-01 and B-03 acceptance preparation. It was verified in regression fixtures, with hosted Clerk and authenticated WebSocket verification still externally blocked. B-02 remains partial pending all-client coordination and offline recovery verification. No requirement group changed status. All 73 IDs are retained.
