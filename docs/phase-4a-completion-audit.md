# Phase 4A completion audit

Compared all 347 starting files against the Phase 3C ZIP. All 73 original requirements are preserved below in original order. Prior register wording states the underlying acceptance requirement. Source and test entries are evidence of the named change or surviving behavior, and unresolved requirements retain their state.

## Status totals

- Implemented but external integration testing blocked — 21
- Partially implemented — 46
- Implemented and tested — 2
- Failed testing — 0
- Not implemented — 3
- Explicitly unsupported with documented technical justification — 1

The continuation starts from the audited 359-file Phase 4A source. The Phase 4A continuation retained its original counts. The release-candidate totals above include the closure of ACAD-04.


## Continuation verification

- Clean `npm ci --offline --cache ../npm-cache --no-audit --no-fund` installed 594 packages. The supplied lockfile is unchanged.
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` passed. Vitest passed 120 tests across 16 files. Database tests used isolated PostgreSQL-compatible fixtures.
- `npm run test:e2e -- --workers=1` against the production build in Microsoft Edge passed 23 tests. Ten credential-dependent scenarios skipped. The relative-page navigation test passed.
- Poppler rendered all four synthetic report pages. Independent pypdf extraction still altered logical Bengali order or spacing, so ACAD-04 remains failed.
- Migrations 0027 and 0028 are required. Back up the target staging branch and run `npm run db:migrate` with its existing database configuration. No new environment variable is required.

## Requirement-by-requirement review

### A-01 · Phase 1A

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Core / database and signed-out browser regression retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify Clerk email, configured OAuth providers, verified webhook and session lifetime against staging.
- Dependency, security and remediation — Clerk provider and browser states. Configure staging identity flows. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.
- Phase 4B — Status unchanged. Clerk Backend API authentication verified live. Disposable browser and webhook workflows remain release-blocking.
- Phase 5B — Status unchanged. The web staging allowlist and fixture denial passed. Hosted Clerk sign-in and webhook acceptance remain pending.


### A-02 · Phase 1A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Core / database and signed-out browser regression retained; these regressions do not close the gap.
- Remaining implementation or verification — Release-grade performance and hosting readiness remain untested. Public project publishing is outside Phase 1G.
- Dependency, security and remediation — Rate limits, recovery plans and hosted performance. Run isolated staging capacity tests before release. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### B-01 · Phase 1B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. File-management, database, and IDE transport fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify private binary upload, download, signatures, quotas, owner purge, ZIP import/export and retained asset round trips with real credentials.
- Dependency, security and remediation — Private Blob, PostgreSQL, Clerk. Run the staged asset lifecycle tests. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### B-02 · Phase 1B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — ZIP export checks hashes of all open documents in the selected scope against the repeatable-read snapshot used to build the archive. The workspace retries while its captured drafts are still pending.
- Source and evidence — Workspace export client, project export route and tests/file-management.test.ts.
- Remaining implementation or verification — Independent tabs and offline clients have no coordinated flush barrier. Offline restart, cross-tab recovery and revocation still need browser acceptance.
- Dependency, security and remediation — Local cache isolation and effective permission revocation. Test offline transitions and tighten device-level cleanup. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.
- Phase 4B — Status unchanged. The realtime sync authorization gate rechecks the joined account, role, project and live document. tests/database.test.ts covers downgrade, suspension, expiry, retirement and cross-project denial. Authenticated browser recovery and the shared flush barrier remain release-blocking.
- Phase 5A — Status unchanged. Shared snapshot/ZIP replacement fails before mutation if another writer has access. The project-work and file-management fixture suites cover preservation and safe alternatives. Browser recovery, all-client save and live acceptance remain release-blocking.


### B-03 · Phase 1B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. File-management, database, and IDE transport fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Release-grade authenticated WebSocket load and latency profiles remain outstanding.
- Dependency, security and remediation — Hosted realtime and database pool. Use bounded authenticated probes and staging load tests. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.
- Phase 4B — Status unchanged. The local realtime server returned eight policy closes for invalid auth. Signed and hosted load acceptance remains release-blocking.
- Phase 5A — Status unchanged. Realtime pre-auth limits and health probe coalescing are in place. Hosted testing and authenticated capacity remain release-blocking.
- Phase 5B — Status unchanged. Local realtime origin rejection and unlisted fixture denial passed. Hosted authenticated connectivity and capacity remain pending.


### C-01 · Phase 1C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Execution Edge fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Preview supports a limited DOM bridge. Arbitrary DOM APIs, external networking, npm packages and unbundled Python packages are unavailable within the current isolation design.
- Dependency, security and remediation — Sandbox capability and CSP boundaries. Evaluate supported APIs without relaxing isolation. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### C-02 · Phase 1C

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Local links between approved HTML pages navigate within the isolated preview.
- Source and evidence — Execution preview source, frame and tests/e2e/execution.spec.ts.
- Remaining implementation or verification — External navigation remains blocked by preview policy. Linked project images, fonts and broader DOM compatibility are open.
- Dependency, security and remediation — Deployed headers and bundled assets. Run browser tests against staging. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### D-01 · Phase 1D

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — The chat reconciles edits throughout the loaded window and can request older matching messages within bounded history.
- Source and evidence — packages/db/src/chat-reads.ts, the messaging route and chat panel, and tests/messaging.test.ts.
- Remaining implementation or verification — Richer Markdown and live multi-account acceptance remain open.
- Dependency, security and remediation — Safe rendering and realtime message revisions. Paginate/reconcile revisions and retain inert markup. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.
- Phase 5A — Status unchanged. Chat history preserves its scroll anchor and memoizes code snippets. Authenticated browser scroll and hosted messaging remain unverified.


### D-02 · Phase 1D

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Messaging fixtures and signed-out Edge routes retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify direct messaging consent, inbox, workspace chat, presence, signed-in developer sharing, mobile QA and live private attachments. Office formats remain unsupported.
- Dependency, security and remediation — Clerk, PostgreSQL, realtime and Blob. Run two-account and attachment lifecycle suites. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### E-01 · Phase 1E

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. IDE and project fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify editor tab and split view restoration, remote cursors, preferences, project UI actions, and binary duplication.
- Dependency, security and remediation — Live collaboration and Blob. Run authenticated browser suite and provider fixtures. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### E-02 · Phase 1E

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. IDE and project fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Project-wide replacement, remappable shortcuts and arbitrary stack-trace diagnostics are missing. Search cancellation still needs authenticated UI coverage.
- Dependency, security and remediation — Refactor safety and persisted input. Add scoped implementations and browser coverage. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### E-03 · Phase 1E

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. IDE and project fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Phase 1G adds guarded self-service deletion. Individually owned projects require manual removal and ownership transfer stays explicit. Provider retry and out-of-band ownership recovery need validation.
- Dependency, security and remediation — Clerk deletion, owner protection and disabled identities. Test on disposable users and add audited ownership recovery. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### F-01 · Phase 1F

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Project-work fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify Kanban drag-and-drop, accessibility, Monaco/task links, chat sharing and task attachments on signed-in browsers.
- Dependency, security and remediation — Clerk, realtime and private Blob. Run authenticated workflows and accessibility review. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### F-02 · Phase 1F

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Project-work fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Direct supporting uploads for manual contributions, documentation classification, historical roles and retention job are pending. Editing signals are approximate.
- Dependency, security and remediation — Contribution privacy and metric accuracy. Keep transparent labels and implement scoped attachments/retention. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### F-03 · Phase 1F

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Selected standalone tombstones can be restored atomically with fresh document IDs. All target paths and quotas are validated before any write.
- Source and evidence — apps/web/lib/project-tree.ts and tests/file-management.test.ts.
- Remaining implementation or verification — Folder groups retain the separate restore flow. Verify Blob restore and stale offline reconnect against staging.
- Dependency, security and remediation — Blob integrity and document identity isolation. Run concurrent restores against staging. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.
- Phase 5A — Status unchanged. Shared replacement is gated and fixture restoration to a new path remains available. Binary and stale offline reconnect acceptance still block release.


### G-01 · Phase 1G

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Platform fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Target-addressed invitation delivery is absent. Notification grouping is category filtering, and desktop delivery requires an open tab.
- Dependency, security and remediation — Recipient privacy and bounded fan-out. Add recipient-bound invitation lifecycle and expand grouping. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### G-02 · Phase 1G

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Platform fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify notification delivery, desktop permission, read states across tabs, deadlines and suspension revocation with real Clerk and both services.
- Dependency, security and remediation — Realtime identity and token refresh. Run authenticated multi-user browser and load coverage. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### G-03 · Phase 1G

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Platform fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Moderation lacks requester follow-up, explicit escalation and assignment to other moderators. Project evidence access remains metadata-only.
- Dependency, security and remediation — Scoped and audited evidence. Add explicit audited action types and purpose-limited review. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### G-04 · Phase 1G

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Discovery throttling uses an atomic account-scoped database window shared by app instances. Purge removes account counters.
- Source and evidence — packages/db/src/rate-limits.ts, migration 0028, and tests/messaging.test.ts.
- Remaining implementation or verification — Global quota administration, other distributed abuse controls, provider inventory and hosted telemetry remain open.
- Dependency, security and remediation — Provider credentials, rate limits and production observability. Add staged provider inventory, quota policies and security telemetry. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.
- Phase 4B — Status unchanged. Private Blob provider round-trip, unsigned-access denial, scoped cleanup and read-only Neon schema checks passed. Application authorization and retention acceptance remain release-blocking.

### G-05 · Phase 1G

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Platform fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify provider deletion, recent-session enforcement, webhooks and live reference-aware cleanup.
- Dependency, security and remediation — Outbox recovery and account ownership. Use disposable test identities and private Blob files. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### AI-01 · Phase 2A

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. AI/viva fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Live Gemini streaming, structured question generation, answer feedback, quota responses and cancellation.
- Dependency, security and remediation — Google AI Studio credentials, selected model, disposable Clerk identity and PostgreSQL. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### AI-02 · Phase 2A

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. AI/viva fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Signed-in Monaco insertion and replacement, split-editor targeting, actual two-account stale edit and mobile panel coexistence.
- Dependency, security and remediation — Clerk, PostgreSQL and realtime. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### AI-03 · Phase 2A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. AI/viva fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Secret redaction is heuristic. Exact local preview and role checks are implemented. Account-specific provider retention and enterprise privacy guarantees require operational verification.
- Dependency, security and remediation — Current Gemini service and terms. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### AI-04 · Phase 2A

- Previous status — Partially implemented.
- Current status — Implemented and tested.
- Implementation — Server transitions accrue active time under the session lock. The advisory timer freezes during pauses; repeat pause/resume is idempotent.
- Source and evidence — apps/web/lib/ai/viva-clock.ts; apps/web/lib/ai/actions.ts; apps/web/app/viva/viva.tsx; migration 0025. tests/remediation.test.ts; tests/ai-viva.test.ts.
- Remaining implementation or verification — Previously paused records have no reconstructable pause history. Credentialed UI walkthrough remains part of AI-06.
- Dependency, security and remediation — A durable paused-time clock would require a session schema change. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### AI-05 · Phase 2A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Retention maintenance now purges old usage ledger records in bounded batches with a configurable 35–365 day window.
- Source and evidence — packages/db/src/platform-maintenance.ts; .env.example. tests/platform.test.ts.
- Remaining implementation or verification — Provider cost reconciliation and deployment scheduler validation remain open.
- Dependency, security and remediation — Secure retention policy and provider integration. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### AI-06 · Phase 2A

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. AI/viva fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Signed-in privacy settings, private history deletion, question bank actions and mock viva controls require full credentialed browser review.
- Dependency, security and remediation — Clerk, PostgreSQL and opt-in Gemini. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### REV-01 · Phase 2B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Review/replay/debugging fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify two-account Monaco gutter movement, attachment loss on edit or restore, inline discussions, and collaborative suggestion application in the signed-in workspace.
- Dependency, security and remediation — Clerk, PostgreSQL and realtime. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### REV-02 · Phase 2B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Review/replay/debugging fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Anchors cover whole lines. Independent per-reviewer votes and automatic consensus rules are unavailable. One eligible reviewer decision moves status, while prior decisions stay in history.
- Dependency, security and remediation — More granular range UI and configurable approval rules. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### REV-03 · Phase 2B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Replay can pin any retained text checkpoint and compare it to another checkpoint of the same file in Monaco. Both checkpoint reads use one authorized transaction.
- Source and evidence — apps/web/lib/collab-work/actions.ts, replay/panel.tsx and tests/review-replay-debugging.test.ts.
- Remaining implementation or verification — A comparison cannot yet create a formal review with retained checkpoint references.
- Dependency, security and remediation — Explicit replay-to-review selection and retention policy. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### REPLAY-01 · Phase 2B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Review/replay/debugging fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Replay uses observed checkpoints. Pre-Phase 2B editing history is limited to retained snapshots, and checkpoint attribution and exact edit playback are unavailable.
- Dependency, security and remediation — Reliable attribution would require an independently qualified recording model. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### REPLAY-02 · Phase 2B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Review/replay/debugging fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify real persisted checkpoints, archived-project access, read-only Monaco teardown, retention load and stale offline reconnection on staging.
- Dependency, security and remediation — Clerk, PostgreSQL and realtime. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### DBG-01 · Phase 2B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Review/replay/debugging fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify invitations, joined posting, real execution sharing, project sockets, bookmark decorations and private AI-assisted debugging with two signed-in accounts.
- Dependency, security and remediation — Clerk, PostgreSQL, realtime and optional Gemini. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### DBG-02 · Phase 2B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Review/replay/debugging fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Users explicitly share browser results with source fingerprints. Re-running a historical shared revision from the session is unavailable. Runtime stepping, call stack inspection and real breakpoints are unsupported.
- Dependency, security and remediation — Isolated, version-specific runtime instrumentation would need separate design. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-01 · Phase 2C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Current-membership aggregates and immutable generated data are covered locally. Snapshot-bound report metrics, fuller task trends, broader review breakdowns and project-wide historical team roster are open.
- Dependency, security and remediation — Version historical inputs and define denominator and attribution semantics. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-02 · Phase 2C

- Previous status — Not implemented.
- Current status — Partially implemented.
- Implementation — Project owner-creators can grant current members expiring, revocable access to eligible generated PDF, JSON and CSV downloads.
- Source and evidence — apps/web/lib/academic/sharing.ts; academic route and report center; migration 0026. tests/academic.test.ts.
- Remaining implementation or verification — Submission ZIP sharing and recipient approval separate from the owner remain open. Revocation applies to later requests; copies already downloaded remain with the recipient.
- Dependency, security and remediation — Design revocable recipient grants and access audits before allowing sharing. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-03 · Phase 2C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — PDF supports covers, contents lists, basic chart bars, pagination and two paper sizes. Page-numbered contents, tagged PDF, custom logos and broader script coverage remain open.
- Dependency, security and remediation — Validate untrusted images before allowing logos. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-04 · Phase 2C

- Previous status — Failed testing.
- Current status — Implemented and tested.
- Implementation — Embedded Type 3 vector glyphs render shaped lines while ToUnicode supplies logical text.
- Source and evidence — apps/web/lib/academic/pdf-bengali.ts, tests/academic.test.ts, scripts/verify-academic-pdfs.py and independent Poppler, pypdf and pdfplumber checks.
- Remaining implementation or verification — Exact Bengali and mixed-language extraction and search are verified. Viewer-specific selection behavior remains a compatibility limitation.
- Dependency, security and remediation — Verify a renderer with standards-compliant ToUnicode mappings across extractors. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.
- Phase 4B — Status unchanged. Four synthetic pages rendered correctly and English extracted exactly. Independent pypdf still fails exact Bengali extraction.
- Phase 5A — Status unchanged. Four pages rendered and English extracted. Independent exact logical Bengali extraction still failed.


### ACAD-05 · Phase 2C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Markdown files have template/category/order/preview through the project workspace. Rich Markdown, documentation-specific editor and registry recovery on file identity replacement remain open.
- Dependency, security and remediation — Keep Markdown inert and make restore identity behavior explicit. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-06 · Phase 2C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Existing approved-context AI Assistant and manual draft acceptance work together. Direct documentation prompts and a dedicated draft acceptance flow are open.
- Dependency, security and remediation — Preserve provider consent and require human review before edits. Gemini staging integration. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-07 · Phase 2C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Bounded ZIP generation with validation, source selection and hashes is covered. Automatic expiry, richer package templates, background jobs and local-only state detection are open.
- Dependency, security and remediation — Keep archives creator-only and preserve storage quotas and stale-state protections. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-08 · Phase 2C

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify academic settings, report UI and download, two-account documentation, live PostgreSQL migration, Blob retention and post-revocation access. Browser fixture requires signed-in state.
- Dependency, security and remediation — Use isolated Clerk accounts, PostgreSQL, realtime and private Blob with synthetic data. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### ACAD-09 · Phase 2C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Academic fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Date, scope, ID privacy, origin, ZIP, fingerprint and PDF tests run locally. Dedicated fixtures for detailed review thread counts, package size ceilings and documentation AI acceptance are still needed.
- Dependency, security and remediation — Expand negative tests for credentialed and isolated cases without using private data. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-01 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — An owner may hand off an eligible classroom to an active teaching assistant with independent faculty approval and available quota.
- Source and evidence — Classroom actions, enrollment transaction and tests/classrooms.test.ts.
- Remaining implementation or verification — General co-instructor delegation and academic moderation remain open.
- Dependency, security and remediation — Purpose-limited handoffs and moderation with no unrestricted grade access. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-02 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Individual/team mode, assignment release and deadlines, append-only policy versions, starter outlines, extension rules, required package components and file restrictions are implemented. Rich attachments, arbitrary starter files, required report categories/sections and demonstration URL validation remain open.
- Dependency, security and remediation — Private attachment quotas, explicit deliverable schemas and retention. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-03 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Teams use recipient invitations, acceptance, capacity checks and recorded instructor changes. An optional instructor approval step for student invitation acceptance and authorized project member synchronization remain open.
- Dependency, security and remediation — Separate membership grants and policy controls. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-04 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Students and authorized classroom staff can download a PDF receipt for an immutable attempt.
- Source and evidence — Classroom submission route, assignment UI and tests/classrooms.test.ts.
- Remaining implementation or verification — Selective bulk submission ZIP exports, additional attempt policies and large artifact offloading remain open.
- Dependency, security and remediation — Private storage and verifiable export limits. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-05 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Explicitly linked projects expose aggregate task, editing signal, contribution, code review and snapshot counts. Detailed contributor evidence, reporting filters and a privacy-preserving debugging summary remain open.
- Dependency, security and remediation — Verify project consent and keep private diagnostics out of academic reports. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-06 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Versioned integer rubric criteria, guidance, score checks, individual adjustments, revisions, selected batch publication and gradebook CSV are implemented. Rubric weights, performance level editors, rubric lifecycle controls and publish-all jobs remain open.
- Dependency, security and remediation — Define grading semantics and preserve captured marks. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-07 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Students can see totals from prior published grade revisions. Staff-only revision reasons stay outside the student projection.
- Source and evidence — Classroom actions and assignment UI.
- Remaining implementation or verification — Per-criterion history, attachments, rubric-result exports and office-specific moderation remain open.
- Dependency, security and remediation — Preserve recipient isolation and immutable anchors. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-08 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Extension notices are durable, preference-aware and deduplicated for the active individual or team roster.
- Source and evidence — apps/web/lib/classrooms/assignments.ts; actions.ts; notifications/center.tsx. tests/classrooms.test.ts.
- Remaining implementation or verification — Classroom WebSocket subscriptions and submission rejection notices remain open.
- Dependency, security and remediation — Revalidate recipients on subscriptions and reconnect. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-09 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Gradebook, roster export, latest attempt progress, grade distributions and classroom aggregates are backed by stored records. Assignment completion trends over configurable periods and broader institution-level aggregate/storage accounting remain open.
- Dependency, security and remediation — Cap query windows, avoid sensitive small-group rollups. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### CLS-10 · Phase 3A

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Owner-directed handoff is audited and preserves existing classroom records.
- Source and evidence — Classroom enrollment transaction and tests/classrooms.test.ts.
- Remaining implementation or verification — Administrator recovery of stranded classrooms, former-student access policy and scheduled retirement remain open.
- Dependency, security and remediation — Operator-controlled records policy and audited handoff. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### CLS-11 · Phase 3A

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Production Clerk and PostgreSQL migration, multi-account classroom sessions, private source binaries and scheduled maintenance need Phase 4 verification. Local tests cover authorization and canonical submission fixtures.
- Dependency, security and remediation — Configured staging services and synthetic users. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### CLS-12 · Phase 3A

- Previous status — Not implemented.
- Current status — Not implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Classroom fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Classroom-specific authenticated WebSocket subscriptions and durable room update events. Server Actions refresh views and reuse the notification feed.
- Dependency, security and remediation — Design permission-aware event delivery before adding subscriptions. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-01 · Phase 3B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Validate live Clerk-bound callback, expiring tokens, refresh rotation, selected repository installation changes, and disconnect/revoke.
- Dependency, security and remediation — Phase 4B GitHub App and Clerk fixture accounts. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### GH-02 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Repository pages support local filtering and sorting per provider page. Full account-wide search, GitHub Enterprise and larger authorized repository windows remain open.
- Dependency, security and remediation — Provider quota and installation authorization checks. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-03 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Nested public/private import, Blob support and explicit Git path exclusions. Provider-backed binary verification and full preview-time content and asset scanning remain open.
- Dependency, security and remediation — Size-bounded fetch and private Blob credentials. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-04 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Repository creation, confirmed options and linking work separately. New empty repository bootstrapping and automatic initial branch creation remain open.
- Dependency, security and remediation — Require explicit visibility and App permission. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-05 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Stable staged bytes, actual Git blobs/trees/commits, verified non-force reference update. Exact compare-and-swap for external forced branch resets, rename tracking and larger commit batching remain open.
- Dependency, security and remediation — Provider REST limitations. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-06 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Pull and branch-switch previews surface case and file/folder collisions between remote changes and divergent local paths. Applying a merge still validates the resulting tree before mutation.
- Source and evidence — apps/web/lib/github/provider.ts, source-control/panel.tsx, and tests/github.test.ts.
- Remaining implementation or verification — Coordinated collision resolution, shared destructive pull, the all-client flush protocol and live GitHub acceptance remain open.
- Dependency, security and remediation — Protect pending offline shared edits. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### GH-07 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Branch heads, commits, PR details, issue listing and verified task/review references. Dedicated backlinks on all work surfaces, chat cards, issue creation, and full provider review/task sync remain open.
- Dependency, security and remediation — Avoid automatic publication of private feedback or broad issue write scopes. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-08 · Phase 3B

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — A database-backed administrator pause control gates provider operations and ordinary webhook processing. Revocation processing remains available.
- Source and evidence — apps/web/lib/github/policy.ts; actions.ts; auth.ts; admin/github; migration 0025. tests/github.test.ts.
- Remaining implementation or verification — Operator telemetry and live collaborator notifications remain open.
- Dependency, security and remediation — Protect private repo details and avoid replay. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### GH-09 · Phase 3B

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. GitHub fixture transport retained; these regressions do not close the gap.
- Remaining implementation or verification — Run live repository creation, protected branch checks, private binary use, push/pull, PR operations and webhooks. Local tests instrument Octokit with synthetic responses.
- Dependency, security and remediation — GitHub App permissions, private fixtures, Blob and Phase 4B staging. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### GH-10 · Phase 3B

- Previous status — Not implemented.
- Current status — Explicitly unsupported with documented technical justification.
- Implementation — Retained unsupported Git boundaries.
- Source and evidence — docs/github-synchronization.md. Existing staged/non-force GitHub regression fixtures.
- Remaining implementation or verification — Hosted REST source control has no native checkout/LFS/submodule execution or automatic merge/deletion. These require a different lifecycle, quota and provider policy design.
- Dependency, security and remediation — Git object lifecycle, separate execution and repository policy design. Low.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-01 · Phase 3C

- Previous status — Not implemented.
- Current status — Not implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Execute C, C++, Java, PHP, Rust or Go.
- Dependency, security and remediation — Preserve editing-only labels pending an actually tested compiler and isolated runtime. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-02 · Phase 3C

- Previous status — Not implemented.
- Current status — Not implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Separate remote compiler infrastructure, job lifecycle and job administration.
- Dependency, security and remediation — Use isolated compute with no app secrets and validate termination and limits before exposure. Critical before any optional remote rollout.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### RUN-03 · Phase 3C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Module lists work for project JS, TS and Python. Full type checking, virtual working-directory controls and stronger cross-file diagnostics remain open.
- Dependency, security and remediation — Keep relative allowlists and verify compiler resource bounds. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-04 · Phase 3C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — SQLite runs actual scripts, selected queries and bounded CSV. Reusable local database state and maximal resource enforcement remain open.
- Dependency, security and remediation — Keep databases isolated from Neon and cap state persistence. High.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-05 · Phase 3C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Account-private run presets and test suites persist across devices. Eligible project members can publish a shared test suite with revision checks and run that suite.
- Source and evidence — Execution settings actions, migration 0027, execution panel and tests/file-management.test.ts.
- Remaining implementation or verification — Durable run history and signed-in hosted acceptance remain open.
- Dependency, security and remediation — Design scoped storage, retention and explicit visibility with synthetic data. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-06 · Phase 3C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Relative anchor links can navigate between allowlisted project HTML pages through a token-bound parent bridge.
- Source and evidence — Preview source and frame, execution panel and tests/e2e/execution.spec.ts.
- Remaining implementation or verification — Local images, fonts and broader DOM compatibility remain open.
- Dependency, security and remediation — Preserve the opaque origin and block external resources. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-07 · Phase 3C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Recommendations and existing explicit debugging and AI paths work. Faculty runs from frozen artifacts, example tests and dedicated failed-test AI prompts remain open.
- Dependency, security and remediation — Separate grades, confidential inputs and immutable source. Medium.
- Release-blocking scope — No standalone blocker for credentialed staging. The documented scope and dependencies still apply.

### RUN-08 · Phase 3C

- Previous status — Implemented but external integration testing blocked.
- Current status — Implemented but external integration testing blocked.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Verify account-scoped workspace, authorized project source, diagnostic handoff, and assignment workflows in staged signed-in browsers.
- Dependency, security and remediation — Clerk, PostgreSQL, Yjs realtime and optional Gemini. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.

### RUN-09 · Phase 3C

- Previous status — Partially implemented.
- Current status — Partially implemented.
- Implementation — Reviewed. No Phase 4A implementation change for this ID.
- Source and evidence — Existing feature implementation and phase inventory in status.md. Advanced execution policy and Edge runtime fixtures retained; these regressions do not close the gap.
- Remaining implementation or verification — Actual Edge isolation tests, strict output bounds and admin capability registry. Browser hardware memory ceilings, wider browser suite and aggregate telemetry remain open.
- Dependency, security and remediation — Device exhaustion remains possible. Require a dedicated hosted isolation design before exposing remote jobs. High.
- Release-blocking scope — Yes, before public use of the affected workflow. See release-blockers.md.
