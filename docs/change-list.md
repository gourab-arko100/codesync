# Phase 2B change list

Compared byte-for-byte with the authoritative Phase 2A archive.

## Added (29)

- `apps/web/app/projects/[project]/debugging/page.tsx`
- `apps/web/app/projects/[project]/debugging/panel.tsx`
- `apps/web/app/projects/[project]/replay/page.tsx`
- `apps/web/app/projects/[project]/replay/panel.tsx`
- `apps/web/app/projects/[project]/reviews/page.tsx`
- `apps/web/app/projects/[project]/reviews/panel.tsx`
- `apps/web/lib/ai/redaction.ts`
- `apps/web/lib/collab-work/actions.ts`
- `apps/web/lib/collab-work/anchors.ts`
- `apps/web/lib/collab-work/contracts.ts`
- `apps/web/lib/collab-work/debugging.ts`
- `apps/web/lib/collab-work/replay.ts`
- `apps/web/lib/collab-work/reviews.ts`
- `docs/code-replay.md`
- `docs/code-review.md`
- `docs/collaborative-debugging.md`
- `packages/db/drizzle/0011_review_replay_debugging.sql`
- `packages/db/drizzle/0012_review_activity_links.sql`
- `packages/db/drizzle/0013_replay_retention_index.sql`
- `packages/db/drizzle/0014_review_base_fingerprint.sql`
- `packages/db/drizzle/0015_review_suggestion_verification.sql`
- `packages/db/drizzle/meta/0011_snapshot.json`
- `packages/db/drizzle/meta/0012_snapshot.json`
- `packages/db/drizzle/meta/0013_snapshot.json`
- `packages/db/drizzle/meta/0014_snapshot.json`
- `packages/db/drizzle/meta/0015_snapshot.json`
- `packages/db/src/replay.ts`
- `tests/e2e/review-replay-debugging.spec.ts`
- `tests/review-replay-debugging.test.ts`

## Modified (37)

- `README.md`
- `apps/realtime/.env.example`
- `apps/realtime/src/events.ts`
- `apps/realtime/src/server.ts`
- `apps/web/.env.example`
- `apps/web/app/globals.css`
- `apps/web/app/messages/chat-panel.tsx`
- `apps/web/app/notifications/center.tsx`
- `apps/web/app/projects/[project]/contributions/contribution-panel.tsx`
- `apps/web/app/projects/[project]/history/history-panel.tsx`
- `apps/web/app/projects/[project]/page.tsx`
- `apps/web/app/projects/[project]/tasks/task-board.tsx`
- `apps/web/app/workspace/[project]/editor.tsx`
- `apps/web/app/workspace/[project]/execution-panel.tsx`
- `apps/web/app/workspace/[project]/page.tsx`
- `apps/web/app/workspace/[project]/use-project-events.ts`
- `apps/web/app/workspace/[project]/workspace.tsx`
- `apps/web/lib/ai/context.ts`
- `apps/web/lib/project-work.ts`
- `docs/api.md`
- `docs/architecture.md`
- `docs/change-list.md`
- `docs/collaboration.md`
- `docs/contribution-tracking.md`
- `docs/deployment.md`
- `docs/outstanding-requirements.md`
- `docs/security.md`
- `docs/status.md`
- `docs/testing.md`
- `docs/version-history.md`
- `packages/db/drizzle/meta/_journal.json`
- `packages/db/src/index.ts`
- `packages/db/src/platform-maintenance.ts`
- `packages/db/src/platform.ts`
- `packages/db/src/schema.ts`
- `packages/shared/src/index.ts`
- `scripts/platform-maintenance.ts`

## Deleted (0)

None.

## Dependencies and configuration

No new dependencies. The npm lockfile is unchanged. Both environment examples list CODESYNC_REPLAY_ENABLED, CODESYNC_REPLAY_CHECKPOINTS, CODESYNC_REPLAY_RETENTION_DAYS, and CODESYNC_REPLAY_INTERVAL_SECONDS. Migrations 0011 through 0015 are additive.

## Phase 2C source changes

Compared with the Phase 2B source archive. No source files were deleted.

### Added files

- `apps/web/app/api/projects/[project]/academic/route.ts`
- `apps/web/app/projects/[project]/academic/center.tsx`
- `apps/web/app/projects/[project]/academic/page.tsx`
- `apps/web/lib/academic/actions.ts`
- `apps/web/lib/academic/contracts.ts`
- `apps/web/lib/academic/package.ts`
- `apps/web/lib/academic/pdf.ts`
- `apps/web/lib/academic/report.ts`
- `apps/web/lib/academic/templates.ts`
- `docs/academic-reports.md`
- `docs/pdf-generation.md`
- `docs/project-documentation.md`
- `docs/submission-packages.md`
- `docs/submission-validation.md`
- `packages/db/drizzle/0016_academic_exports.sql`
- `packages/db/drizzle/meta/0016_snapshot.json`
- `tests/academic.test.ts`
- `tests/e2e/academic.spec.ts`

### Modified files

- `README.md`
- `apps/web/app/globals.css`
- `apps/web/app/projects/[project]/page.tsx`
- `apps/web/lib/actions.ts`
- `apps/web/next.config.ts`
- `apps/web/package.json`
- `docs/ai-assistant.md`
- `docs/api.md`
- `docs/architecture.md`
- `docs/change-list.md`
- `docs/contribution-tracking.md`
- `docs/deployment.md`
- `docs/gemini-integration.md`
- `docs/outstanding-requirements.md`
- `docs/security.md`
- `docs/status.md`
- `docs/testing.md`
- `docs/version-history.md`
- `package-lock.json`
- `packages/db/drizzle/meta/_journal.json`
- `packages/db/src/account-lifecycle.ts`
- `packages/db/src/schema.ts`
- `packages/db/src/snapshots.ts`
- `packages/db/src/storage-maintenance.ts`

### Dependencies and migration

PDFKit ^0.21.0, @types/pdfkit ^0.17.7, @fontsource/noto-sans ^5.3.0 and @fontsource/noto-sans-bengali ^5.3.0 were added to the web workspace. Phase 2C introduces no production environment variables. Run npm run db:migrate to apply 0016 after configuring the database. The optional CODESYNC_ACADEMIC_SAMPLE_DIR variable is used only by the synthetic test fixture.

## Phase 3A source changes

Compared with the Phase 2C release archive. No files were deleted. The dependency manifest and lockfile are unchanged. There are no new production environment variables. Phase 3A uses the existing PostgreSQL connection, Clerk account roles, and the configured project storage and maintenance facilities.

### Added source files

- `apps/web/app/admin/faculty/page.tsx`
- `apps/web/app/api/classrooms/[classroom]/route.ts`
- `apps/web/app/classrooms/[classroom]/attempt/[attempt]/evaluation.tsx`
- `apps/web/app/classrooms/[classroom]/attempt/[attempt]/page.tsx`
- `apps/web/app/classrooms/[classroom]/attempt/[attempt]/source.tsx`
- `apps/web/app/classrooms/[classroom]/bulk.tsx`
- `apps/web/app/classrooms/[classroom]/gradebook/page.tsx`
- `apps/web/app/classrooms/[classroom]/page.tsx`
- `apps/web/app/classrooms/[classroom]/room.tsx`
- `apps/web/app/classrooms/[classroom]/submissions/page.tsx`
- `apps/web/app/classrooms/forms.tsx`
- `apps/web/app/classrooms/page.tsx`
- `apps/web/lib/classrooms/access.ts`
- `apps/web/lib/classrooms/actions.ts`
- `apps/web/lib/classrooms/assignments.ts`
- `apps/web/lib/classrooms/contracts.ts`
- `apps/web/lib/classrooms/enrollment.ts`
- `apps/web/lib/classrooms/gradebook.ts`
- `apps/web/lib/classrooms/reads.ts`
- `apps/web/lib/classrooms/review-queue.ts`
- `apps/web/lib/classrooms/submission.ts`
- `docs/academic-privacy.md`
- `docs/academic-submissions.md`
- `docs/assignments.md`
- `docs/classroom-management.md`
- `docs/faculty-system.md`
- `docs/rubrics-and-grading.md`
- `packages/db/drizzle/0017_classroom_workflows.sql`
- `packages/db/drizzle/0018_classroom_attempt_indexes.sql`
- `packages/db/drizzle/0019_classroom_safeguards.sql`
- `packages/db/drizzle/0020_classroom_team_invitations.sql`
- `packages/db/drizzle/0021_classroom_feedback_notes.sql`
- `packages/db/drizzle/0022_classroom_policy_history.sql`
- `packages/db/drizzle/meta/0017_snapshot.json`
- `packages/db/drizzle/meta/0018_snapshot.json`
- `packages/db/drizzle/meta/0019_snapshot.json`
- `packages/db/drizzle/meta/0020_snapshot.json`
- `packages/db/drizzle/meta/0021_snapshot.json`
- `packages/db/drizzle/meta/0022_snapshot.json`
- `tests/classrooms.test.ts`
- `tests/e2e/classrooms.spec.ts`

### Modified source files

- `README.md`
- `apps/web/app/[info]/page.tsx`
- `apps/web/app/admin/page.tsx`
- `apps/web/app/dashboard/page.tsx`
- `apps/web/app/globals.css`
- `apps/web/app/notifications/center.tsx`
- `apps/web/proxy.ts`
- `docs/academic-reports.md`
- `docs/api.md`
- `docs/architecture.md`
- `docs/change-list.md`
- `docs/deployment.md`
- `docs/outstanding-requirements.md`
- `docs/security.md`
- `docs/status.md`
- `docs/submission-packages.md`
- `docs/testing.md`
- `packages/db/drizzle/meta/_journal.json`
- `packages/db/src/account-lifecycle.ts`
- `packages/db/src/platform-maintenance.ts`
- `packages/db/src/platform.ts`
- `packages/db/src/schema.ts`
- `packages/db/src/snapshots.ts`

## Phase 3B source changes

Compared with the Phase 3A source archive. No files were deleted. Phase 3B adds @octokit/rest and updates the npm lockfile. The web environment example documents seven optional settings. Apply migrations 0023–0024 before enabling the integration.

### Added files

- `apps/web/app/admin/github/page.tsx`
- `apps/web/app/api/github/callback/route.ts`
- `apps/web/app/api/github/connect/route.ts`
- `apps/web/app/api/github/webhook/route.ts`
- `apps/web/app/projects/[project]/source-control/page.tsx`
- `apps/web/app/projects/[project]/source-control/panel.tsx`
- `apps/web/app/settings/github/page.tsx`
- `apps/web/app/settings/github/panel.tsx`
- `apps/web/lib/github/actions.ts`
- `apps/web/lib/github/auth.ts`
- `apps/web/lib/github/notices.ts`
- `apps/web/lib/github/provider.ts`
- `apps/web/lib/github/repositories.ts`
- `apps/web/lib/github/source.ts`
- `apps/web/lib/github/sync.ts`
- `docs/github-app-setup.md`
- `docs/github-conflict-resolution.md`
- `docs/github-integration.md`
- `docs/github-security.md`
- `docs/github-synchronization.md`
- `docs/source-control.md`
- `packages/db/drizzle/0023_github_integration.sql`
- `packages/db/drizzle/0024_github_work_references.sql`
- `packages/db/drizzle/meta/0023_snapshot.json`
- `packages/db/drizzle/meta/0024_snapshot.json`
- `tests/e2e/github.spec.ts`
- `tests/github.test.ts`

### Modified files

- `README.md`
- `apps/web/.env.example`
- `apps/web/app/[info]/page.tsx`
- `apps/web/app/admin/page.tsx`
- `apps/web/app/notifications/center.tsx`
- `apps/web/app/projects/[project]/page.tsx`
- `apps/web/app/settings/page.tsx`
- `apps/web/app/workspace/[project]/workspace.tsx`
- `apps/web/package.json`
- `docs/academic-privacy.md`
- `docs/api.md`
- `docs/architecture.md`
- `docs/change-list.md`
- `docs/collaboration.md`
- `docs/deployment.md`
- `docs/outstanding-requirements.md`
- `docs/security.md`
- `docs/status.md`
- `docs/testing.md`
- `docs/version-history.md`
- `package-lock.json`
- `packages/db/drizzle/meta/_journal.json`
- `packages/db/src/account-lifecycle.ts`
- `packages/db/src/schema.ts`

## Phase 3C source changes

Compared with the Phase 3B archive. No files were deleted. The web workspace adds sql.js 1.17.0 and updates the npm lockfile. There are no new environment variables or migrations.

### Added files

- `apps/web/app/admin/runtimes/page.tsx`
- `apps/web/lib/execution/preferences.ts`
- `apps/web/lib/execution/registry.ts`
- `apps/web/lib/execution/run-policy.ts`
- `docs/advanced-execution.md`
- `docs/execution-security.md`
- `docs/phase-4a-remediation.md`
- `docs/remote-execution-setup.md`
- `docs/runtime-architecture.md`
- `docs/sql-workspace.md`
- `docs/supported-languages.md`
- `docs/test-case-runner.md`
- `tests/advanced-execution.test.ts`

### Modified files

- `README.md`
- `apps/web/.env.example`
- `apps/web/app/admin/page.tsx`
- `apps/web/app/classrooms/[classroom]/room.tsx`
- `apps/web/app/projects/[project]/debugging/panel.tsx`
- `apps/web/app/workspace/[project]/execution-panel.tsx`
- `apps/web/app/workspace/[project]/workspace.tsx`
- `apps/web/lib/classrooms/contracts.ts`
- `apps/web/lib/collab-work/contracts.ts`
- `apps/web/lib/execution/assets.ts`
- `apps/web/lib/execution/frame.ts`
- `apps/web/lib/execution/source.ts`
- `apps/web/lib/execution/worker.ts`
- `apps/web/package.json`
- `docs/academic-submissions.md`
- `docs/api.md`
- `docs/architecture.md`
- `docs/change-list.md`
- `docs/code-execution.md`
- `docs/collaborative-debugging.md`
- `docs/deployment.md`
- `docs/outstanding-requirements.md`
- `docs/security.md`
- `docs/status.md`
- `docs/testing.md`
- `package-lock.json`
- `scripts/prepare-execution.mjs`
- `tests/e2e/execution.spec.ts`

## Phase 4A source changes

Compared with the Phase 3C archive. No files were removed and no dependency or lockfile changes were needed. Migrations 0025 and 0026 add the clock, policy and recipient grants. CODESYNC_AI_USAGE_RETENTION_DAYS is optional.

### Added files

- `apps/web/app/admin/github/policy.tsx`
- `apps/web/lib/academic/sharing.ts`
- `apps/web/lib/ai/viva-clock.ts`
- `apps/web/lib/github/policy.ts`
- `docs/phase-4a-completion-audit.md`
- `docs/phase-4b-integration-plan.md`
- `docs/release-blockers.md`
- `packages/db/drizzle/0025_remediation_controls.sql`
- `packages/db/drizzle/0026_academic_report_grants.sql`
- `packages/db/drizzle/meta/0025_snapshot.json`
- `packages/db/drizzle/meta/0026_snapshot.json`
- `tests/remediation.test.ts`

### Modified files

- `.env.example`
- `README.md`
- `apps/web/.env.example`
- `apps/web/app/[info]/page.tsx`
- `apps/web/app/admin/github/page.tsx`
- `apps/web/app/api/github/webhook/route.ts`
- `apps/web/app/api/projects/[project]/academic/route.ts`
- `apps/web/app/editor-cache.tsx`
- `apps/web/app/notifications/center.tsx`
- `apps/web/app/projects/[project]/academic/center.tsx`
- `apps/web/app/viva/viva.tsx`
- `apps/web/app/workspace/[project]/editor.tsx`
- `apps/web/app/workspace/[project]/execution-panel.tsx`
- `apps/web/app/workspace/[project]/workspace.tsx`
- `apps/web/lib/academic/actions.ts`
- `apps/web/lib/ai/actions.ts`
- `apps/web/lib/classrooms/actions.ts`
- `apps/web/lib/classrooms/assignments.ts`
- `apps/web/lib/execution/preferences.ts`
- `apps/web/lib/github/actions.ts`
- `apps/web/lib/github/auth.ts`
- `docs/academic-reports.md`
- `docs/api.md`
- `docs/architecture.md`
- `docs/change-list.md`
- `docs/classroom-management.md`
- `docs/deployment.md`
- `docs/github-integration.md`
- `docs/outstanding-requirements.md`
- `docs/phase-4a-remediation.md`
- `docs/security.md`
- `docs/status.md`
- `docs/supported-languages.md`
- `docs/test-case-runner.md`
- `docs/testing.md`
- `docs/viva-preparation.md`
- `packages/db/drizzle/meta/_journal.json`
- `packages/db/src/platform-maintenance.ts`
- `packages/db/src/schema.ts`
- `tests/academic.test.ts`
- `tests/classrooms.test.ts`
- `tests/github.test.ts`
- `tests/platform.test.ts`

## Phase 4A remediation continuation

Compared byte-for-byte against the 359-file Phase 4A Feature Completion archive.

### Added (7)

- `apps/web/lib/academic/pdf-unicode.ts`
- `apps/web/lib/execution/settings-actions.ts`
- `packages/db/drizzle/0027_workspace_execution_settings.sql`
- `packages/db/drizzle/0028_shared_rate_windows.sql`
- `packages/db/drizzle/meta/0027_snapshot.json`
- `packages/db/drizzle/meta/0028_snapshot.json`
- `packages/db/src/rate-limits.ts`

### Modified (38)

- `apps/web/app/api/classrooms/[classroom]/route.ts`
- `apps/web/app/api/messaging/route.ts`
- `apps/web/app/api/projects/[project]/export/route.ts`
- `apps/web/app/classrooms/[classroom]/attempt/[attempt]/page.tsx`
- `apps/web/app/classrooms/[classroom]/room.tsx`
- `apps/web/app/messages/chat-panel.tsx`
- `apps/web/app/messages/client.ts`
- `apps/web/app/projects/[project]/replay/panel.tsx`
- `apps/web/app/projects/[project]/source-control/panel.tsx`
- `apps/web/app/workspace/[project]/execution-panel.tsx`
- `apps/web/app/workspace/[project]/explorer.tsx`
- `apps/web/app/workspace/[project]/workspace.tsx`
- `apps/web/lib/academic/pdf.ts`
- `apps/web/lib/actions.ts`
- `apps/web/lib/classrooms/actions.ts`
- `apps/web/lib/classrooms/enrollment.ts`
- `apps/web/lib/collab-work/actions.ts`
- `apps/web/lib/execution/frame.ts`
- `apps/web/lib/execution/source.ts`
- `apps/web/lib/github/provider.ts`
- `apps/web/lib/project-tree.ts`
- `docs/change-list.md`
- `docs/outstanding-requirements.md`
- `docs/phase-4a-completion-audit.md`
- `docs/phase-4b-integration-plan.md`
- `docs/release-blockers.md`
- `packages/db/drizzle/meta/_journal.json`
- `packages/db/src/account-lifecycle.ts`
- `packages/db/src/chat-reads.ts`
- `packages/db/src/index.ts`
- `packages/db/src/schema.ts`
- `tests/academic.test.ts`
- `tests/classrooms.test.ts`
- `tests/e2e/execution.spec.ts`
- `tests/file-management.test.ts`
- `tests/github.test.ts`
- `tests/messaging.test.ts`
- `tests/review-replay-debugging.test.ts`

### Deleted (0)

None.

## Phase 4A centralized environment configuration

Compared against the 366-file Phase 4A Remediation Final archive. All migration and audit files are unchanged.

### Added (4)

- `scripts/local-env.cjs`
- `scripts/local-env.d.cts`
- `scripts/run-next.mts`
- `tests/local-env.test.ts`

### Modified (21)

- `.env.example`
- `README.md`
- `apps/realtime/package.json`
- `apps/realtime/src/server.ts`
- `apps/web/package.json`
- `docs/change-list.md`
- `docs/deployment.md`
- `docs/gemini-integration.md`
- `docs/github-app-setup.md`
- `docs/messaging.md`
- `docs/operations.md`
- `docs/phase-4b-integration-plan.md`
- `docs/storage.md`
- `docs/testing.md`
- `drizzle.config.ts`
- `playwright.config.ts`
- `scripts/platform-maintenance.ts`
- `scripts/reconcile-blobs.ts`
- `scripts/ws-smoke.mjs`
- `scripts/ws-sync-smoke.mjs`
- `vitest.config.ts`

### Deleted (2)

- `apps/realtime/.env.example`
- `apps/web/.env.example`

## Phase 4B integration work

### Added (5)

- apps/realtime/src/document-access.ts
- docs/phase-4b-integration-results.md
- docs/phase-5a-final-audit-plan.md
- packages/db/src/connection-url.ts
- scripts/phase-4b-preflight.cjs

### Modified (14)

- .env.example
- README.md
- apps/realtime/src/server.ts
- docs/change-list.md
- docs/deployment.md
- docs/outstanding-requirements.md
- docs/phase-4a-completion-audit.md
- docs/phase-4b-integration-plan.md
- docs/release-blockers.md
- docs/security.md
- drizzle.config.ts
- package.json
- packages/db/src/index.ts
- tests/database.test.ts

### Deleted (0)

None.

## Phase 5A production readiness work

### Added (7)

- docs/phase-5a-accessibility-review.md
- docs/phase-5a-performance-report.md
- docs/phase-5a-regression-results.md
- docs/phase-5a-security-audit.md
- docs/phase-5a-ui-review.md
- docs/phase-5b-deployment-plan.md
- docs/production-readiness.md

### Modified (27)

- README.md
- apps/realtime/src/server.ts
- apps/web/app/[info]/page.tsx
- apps/web/app/globals.css
- apps/web/app/invite/[token]/page.tsx
- apps/web/app/layout.tsx
- apps/web/app/messages/chat-panel.tsx
- apps/web/app/not-found.tsx
- apps/web/app/page.tsx
- apps/web/app/sign-in/[[...slug]]/page.tsx
- apps/web/app/sign-up/[[...slug]]/page.tsx
- apps/web/app/site.tsx
- apps/web/lib/archive-import.ts
- apps/web/next.config.ts
- docs/change-list.md
- docs/outstanding-requirements.md
- docs/phase-4a-completion-audit.md
- docs/release-blockers.md
- docs/status.md
- package-lock.json
- package.json
- packages/db/src/project-features.ts
- packages/db/src/snapshots.ts
- render.yaml
- tests/e2e/site.spec.ts
- tests/file-management.test.ts
- tests/project-work.test.ts

### Deleted (0)

None.

## Phase 5A release candidate

### Added (7)

- apps/realtime/src/saved-document-state.ts
- apps/web/app/workspace/[project]/document-save-state.ts
- apps/web/lib/academic/pdf-bengali.ts
- docs/release-candidate.md
- packages/shared/src/document-save.ts
- scripts/verify-academic-pdfs.py
- tests/document-save.test.ts

### Modified (22)

- apps/realtime/src/server.ts
- apps/web/app/workspace/[project]/editor.tsx
- apps/web/app/workspace/[project]/workspace.tsx
- apps/web/lib/academic/pdf-unicode.ts
- apps/web/lib/academic/pdf.ts
- apps/web/lib/actions.ts
- apps/web/package.json
- docs/change-list.md
- docs/outstanding-requirements.md
- docs/pdf-generation.md
- docs/phase-4a-completion-audit.md
- docs/phase-5a-security-audit.md
- docs/phase-5b-deployment-plan.md
- docs/production-readiness.md
- docs/release-blockers.md
- package-lock.json
- package.json
- packages/shared/src/index.ts
- scripts/prepare-monaco.mjs
- tests/academic.test.ts
- tests/e2e/site.spec.ts
- tests/file-management.test.ts

### Deleted (0)

None.

## Phase 5B deployment and branding

### Added (21)

- apps/web/app/apple-icon.png
- apps/web/app/favicon.ico
- apps/web/app/manifest.ts
- apps/web/app/opengraph-image.alt.txt
- apps/web/app/opengraph-image.png
- apps/web/public/brand/codesync-16.png
- apps/web/public/brand/codesync-192.png
- apps/web/public/brand/codesync-32.png
- apps/web/public/brand/codesync-512.png
- apps/web/public/brand/codesync.svg
- docs/backup-and-recovery.md
- docs/deployment-guide.md
- docs/hosted-integration-results.md
- docs/images/landing-phase5b.png
- docs/production-environment.md
- docs/render-setup.md
- docs/staging-setup.md
- docs/vercel-setup.md
- packages/shared/src/deployment.ts
- tests/deployment.test.ts
- tests/staging-proxy.test.ts

### Modified (31)

- .env.example
- .gitignore
- README.md
- apps/realtime/src/events.ts
- apps/realtime/src/messaging.ts
- apps/realtime/src/notifications.ts
- apps/realtime/src/server.ts
- apps/web/app/[info]/page.tsx
- apps/web/app/dashboard/page.tsx
- apps/web/app/globals.css
- apps/web/app/layout.tsx
- apps/web/app/page.tsx
- apps/web/app/sign-in/[[...slug]]/page.tsx
- apps/web/app/sign-up/[[...slug]]/page.tsx
- apps/web/app/site.tsx
- apps/web/app/workspace/[project]/page.tsx
- apps/web/lib/session.ts
- apps/web/next.config.ts
- apps/web/proxy.ts
- apps/web/vercel.json
- docs/change-list.md
- docs/outstanding-requirements.md
- docs/phase-4a-completion-audit.md
- docs/phase-5b-deployment-plan.md
- docs/production-readiness.md
- docs/release-blockers.md
- packages/shared/src/index.ts
- render.yaml
- scripts/local-env.cjs
- tests/e2e/site.spec.ts
- tests/platform.test.ts

### Deleted (0)

None.

## Unified public product guide

### Added (7)

- apps/web/app/guide/content.ts
- apps/web/app/guide/guide.css
- apps/web/app/guide/navigation.tsx
- apps/web/app/guide/page.tsx
- apps/web/app/sitemap.ts
- apps/web/lib/site-origin.ts
- tests/e2e/guide.spec.ts

### Modified (6)

- apps/web/app/[info]/page.tsx
- apps/web/app/layout.tsx
- apps/web/app/page.tsx
- apps/web/app/site.tsx
- docs/change-list.md
- tests/e2e/site.spec.ts

### Deleted (0)

None. The existing product URLs redirect to guide anchors.

## Vercel production build hotfix

### Modified (4)

- apps/web/lib/execution/assets.ts
- scripts/prepare-execution.mjs
- tests/e2e/execution.spec.ts
- docs/change-list.md

No files were added or deleted. The Vercel root stays `apps/web` with install command
`cd ../.. && npm ci` and build command `npm run build`. Prebuild copies the browser
ES module and matching WASM from the lockfile-pinned `esbuild-wasm` package. The
browser fetches these assets on the first compile or bundle request. Turbopack
does not resolve the package's Node entry for Client Component SSR.
