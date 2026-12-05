# Testing and test accounts

Run npm ci, npm run typecheck, npm run lint, npm test, npm run build and npm run test:e2e from the project root. Edge can be selected with PLAYWRIGHT_CHANNEL=msedge. PGlite verifies migrations and subtree operations locally. The runtime tests use the production static Pyodide and esbuild assets.

Use an isolated Clerk development instance, two different test users, and an isolated PostgreSQL database. Configure the root `.env.local` against those services, migrate the database, and allow http://localhost:3100 in ALLOWED_ORIGINS. Build the web app with its configured Clerk public key, start realtime locally, and start the built web app on port 3100 for the following two separate browser sessions. Complete login in each window and close that session when the dashboard is visible.

    npx playwright codegen --save-storage=../owner-test-state.json http://localhost:3100/sign-in
    npx playwright codegen --save-storage=../editor-test-state.json http://localhost:3100/sign-in

Stop the manually started web server before running the test with its own webServer setting. Set `OWNER_STORAGE_STATE` and `EDITOR_STORAGE_STATE` to the absolute paths in the root `.env.local` or the test process environment, and run:

    npm run test:e2e -- tests/e2e/collaboration.spec.ts

Treat storage snapshots as credentials and keep them out of version control and archives. The test creates an isolated project and covers invitation, two-user editing, chat, active file/folder moves and a role downgrade. For live Blob checks, provide a private test store token, then verify editor upload, viewer download, nonmember denial, missing-token handling, and owner-only purge against a test project.

## Local WebSocket smoke load

Run node scripts/ws-smoke.mjs with the local realtime server running. Optionally set CODESYNC_TEST_WS, CODESYNC_TEST_ORIGIN and CODESYNC_TEST_CONNECTIONS. The harness supports at most 20 loopback connections and measures the malformed-auth rejection path.

This workspace measured eight simultaneous loopback connections. All eight closed with the expected 1008 policy status. Connect times were 13–29 ms, close times were 20–39 ms and the client process RSS was about 50 MiB. The probe never authenticated, so it did not measure server memory, document synchronization latency or database capacity. No production load test was run.

If Windows stalls during Playwright webServer teardown, start the production server separately and set PLAYWRIGHT_BASE_URL to its URL. Then run npm run test:e2e. This disables Playwright-managed server startup and shutdown.

For an authenticated initial-sync probe, set CODESYNC_TEST_DOCUMENT to projectUUID:fileUUID and CODESYNC_TEST_TOKEN to a short-lived Clerk session token for a test member. Then run node scripts/ws-sync-smoke.mjs against the local service. This bounded harness makes no edits and reports synchronization latency, failures, and client RSS. It was not executed in this workspace because test credentials were unavailable.

After migrating to 0003, reuse the two isolated Clerk browser storage states and run npm run test:e2e -- tests/e2e/messaging.spec.ts tests/e2e/collaboration.spec.ts. Enable the recipient account request preference and start the realtime and web services with matching origins. To verify live attachments, configure a private Vercel Blob test token and check uploader, participant and nonmember behavior using an isolated conversation and a small image or text file. Run reconcile-blobs.ts --messaging in dry-run mode first.

Phase 1E local fixtures cover tab limits, protected pending state, search options, project metadata, template files, archive restrictions, duplication, deletion, settings and document multiplexing on a loopback Hocuspocus server. After applying migration 0004, use the owner Clerk storage state and an isolated database to run npm run test:e2e -- tests/e2e/ide.spec.ts. That signed-in scenario covers actual Monaco views, splits, search and the archive workflow. Use the existing owner and editor fixtures for live two-user collaboration and a private test Blob to verify binary copies.

## Phase 1F verification

Run the commands at the top from the repository root. The new PGlite suite uses real incremental migrations and server action entry points with fixture identities. It covers scoped task write/read behavior, retained legacy rows, stale restore IDs, content comparisons, ZIP export, private message exclusion, binary retention, unavailable binary rollback, archive restrictions, and concurrent commands. PGlite serializes requests on a single local connection. Production PostgreSQL contention remains to be tested.

With a configured Clerk development instance and migrated test PostgreSQL, set OWNER_STORAGE_STATE as described above, run the built web service, and execute:

    npm run test:e2e -- tests/e2e/project-work.spec.ts tests/e2e/ide.spec.ts

Also configure EDITOR_STORAGE_STATE and run the complete suite with local realtime for signed-in IDE, editing, and messaging checks. Use a private Blob test store to verify task attachment upload and download, cross-project denial, mixed text/binary export, binary restore, and Trash purge while a snapshot still references the asset. To verify offline stale IDs, open a file as a second member, disconnect it, edit locally, restore an earlier snapshot as the owner, reconnect the old tab, then open the restored file and verify that its saved content remains the checkpoint content. No signed-in browser state or provider token belongs in the source archive.

## Phase 1G testing

The local suite runs all incremental migrations with PGlite, exercises administrative actions without Clerk credentials, and uses a real loopback WebSocket with a fixture verifier. Unit and integration coverage includes realtime reconnection and revocation on the notification socket, stale notices, report privacy, ownership, job deduplication and Blob retry metadata.

For the signed-in platform browser case, configure an isolated Clerk development instance and PostgreSQL, apply all migrations, sign in as an allowlisted administrator and save that browser session with Playwright codegen. Set ADMIN_STORAGE_STATE to the resulting file path. Set OWNER_STORAGE_STATE and EDITOR_STORAGE_STATE as described earlier. Start both services with the same database and matching origin. Run:

    npm run test:e2e -- tests/e2e/platform.spec.ts
    npm run test:e2e

Use a disposable non-owner Clerk account with recent first-factor verification for deletion, and a private staging Blob token for storage tests. Confirm real token revocation on all socket types, measure readiness and reconnect behavior, and verify ownership recovery with a sacrificial project. Review dry-run storage and retention counts before passing --apply to the staging CLI. Keep saved browser sessions and keys outside the repository.

## Phase 2A AI verification

The local suites use real incremental PGlite migrations and explicit provider fixtures. Fixtures exercise context redaction, authorization, review digest checks, cancellation, structured validation, quota enforcement, saved feedback, and history deletion. They do not call Gemini.

For a live browser check, configure an isolated Clerk development instance, PostgreSQL and the web Gemini variables from [Gemini configuration](gemini-integration.md). Run npm run db:migrate, npm run build, and start both configured services. Save a disposable Clerk browser state as described above and set OWNER_STORAGE_STATE to its path. Explicitly opt in to the live provider request with CODESYNC_LIVE_AI_TEST=1. Then run:

    npm run test:e2e -- tests/e2e/ai-viva.spec.ts

Also manually verify a small structured question set, feedback generation, cancellation during streaming, viewer rejection of edits, Monaco preview and reapplication after a collaborator changes the source. Use non-sensitive fixture code. Clear the opt-in flag after the test.

## Phase 2B collaboration verification

Local fixtures use actual incremental PGlite migrations, real Yjs revisions, and a loopback authenticated project event socket with a seeded verifier. Tests cover immutable review decisions, stale review selections, relative anchors, verified suggestions, permission checks, replay capture and cleanup, task links, notices, and invitation-scoped debugging. This does not exercise real Clerk credentials or production PostgreSQL concurrency.

To verify live features, configure the development Clerk instance, the same isolated PostgreSQL for both services, and matching realtime origins. Apply migrations 0011–0015, build, then start the web and realtime services. Record disposable OWNER_STORAGE_STATE and EDITOR_STORAGE_STATE browser sessions as described above. Run:

    npm run test:e2e -- tests/e2e/review-replay-debugging.spec.ts
    npm run test:e2e

With both editor accounts, post a line discussion, insert text before its range, then change the reviewed text and confirm detachment. Apply a suggestion after explicit Monaco preview and verify the saved replacement. Create a snapshot, open isolated replay, seek between checkpoints, and confirm no active source changes. Invite the other editor to a debugging session, explicitly share harmless browser output, and verify the session update. Use the existing Gemini variables only for opted-in AI debugging tests. Never include test browser states or provider credentials in an archive.

## Phase 2C verification

A clean `npm ci --offline` used a populated workspace npm cache. TypeScript, ESLint and the production Next.js build passed. Vitest ran 90 tests, including all 81 Phase 2B and earlier tests and nine new academic cases. It exercises date-filtered task and contribution aggregates, consent, immutable report history, owner and viewer permissions, collaborative document content, stale package rejection, ZIP CRC and manifest hashes, snapshot immutability, membership revocation, origin checks, CSV quoting and PDF pagination.

Playwright ran against the production server in Microsoft Edge. It passed 15 tests, including academic page and download authorization for signed-out requests. Eight credential-dependent scenarios skipped. They require configured Clerk browser states and a seeded PostgreSQL environment, with realtime or Gemini as applicable. Live retained Blob storage requires a separate credentialed check.

The synthetic PDF contained four A4 pages. All pages were rasterized with Poppler and inspected for headings, tables, counts, placement, pagination and Bengali glyph rendering. Independent pypdf extraction recovered the English section titles and task. pypdf reported a Bengali conjunct mapping warning. A long Letter-format fixture spans more than four pages and exercises repeated headers. The synthetic ZIP was reopened with CRC validation and checked against its expected source and manifest hashes.

## Phase 3A checks

Use `npm test -- tests/classrooms.test.ts` to exercise the classroom integration suite against PGlite and the full migration chain. Synthetic fixtures cover faculty application and revocation, invitation restrictions and capacity, assistant scopes, classroom archive and restore, cross-classroom and cross-project authorization, stale or duplicate submissions, immutable artifacts after project deletion, rubric versions, grade privacy and publication, adjustments, line feedback, extensions, notifications and spreadsheet formula safeguards.

The Edge suite includes unauthenticated classroom, receipt, gradebook and archive checks. The signed-in faculty scenario uses optional test-only `FACULTY_STORAGE_STATE` and `TEST_CLASSROOM_ID` fixtures. Live Clerk, PostgreSQL, realtime and private Blob remain Phase 4 checks. Production migration, scheduled worker execution and training-room acceptance tests require the operator's staging setup.

Final Phase 3A results. Clean npm ci from the offline cache, TypeScript, ESLint and production build all passed. Vitest passed 96 tests (90 regressions and six classroom cases). Edge Playwright passed 16 tests and skipped nine credentialed cases. There were no failures in the final runs.

## Phase 3B checks

The GitHub suite instruments the Octokit HTTP transport with synthetic GitHub responses and uses PGlite with the complete migration chain. It verifies PKCE state ownership and replay rejection, token refresh and disconnection, public/private previews and nested import, exact staged bytes, protected and stale branch responses, validated non-force push, stale pull rejection, manual conflict resolution, shared-project protections, snapshotting, document identity replacement, secret-path checks and webhook signature/delivery deduplication. No live GitHub provider operations are part of these tests. The authenticated GitHub browser check requires an enabled App and a valid GITHUB_E2E_STORAGE_STATE fixture. Private Blob integration and actual provider rules are Phase 4B staging checks.

Final results. Clean npm ci from the offline cache, TypeScript, ESLint and the production build passed. Vitest passed 104 tests, including 96 regressions and eight GitHub cases. The Microsoft Edge suite passed 17 tests, skipped ten credentialed cases, and had zero failures. The configured GitHub flow and live API operations remain Phase 4B checks.

## Phase 3C tests

The Edge suite executes actual browser JS, esbuild-compiled TypeScript, Pyodide Python and SQLite WebAssembly. It verifies relative imports, SQL aggregate rows and fresh database state, cancellation of runaway SQLite, blocked JavaScript network and storage access, worker teardown, invalid code, runtime errors and output flooding. Capture results from the [supported language guide](supported-languages.md). Credentialed app sessions are separate from these browser runtime fixtures.

Final results. Clean npm ci from cache, TypeScript, ESLint and production build passed. Vitest passed 108 cases, including all 104 Phase 3B regressions and four new policy tests. Edge passed 22 tests and skipped ten credentialed scenarios. Ten of the passing tests executed or verified actual browser runtimes and preview, including five new cases. Two initial SQLite assertions found a result-relay defect. It was fixed and both cases passed on retest. No remote compiler tests were run.

## Phase 4A regressions

Added checks cover account-specific browser key cleanup, pause-aware clocks, report download grants, operator-only GitHub pause, bounded expiry maintenance, and test deadlines. The class integration fixture checks that team deadline extension notices go only to the active team roster. Browser runtime tests continue to execute JavaScript, TypeScript, Python and SQLite in Edge.

Final results. Clean npm ci from cache, TypeScript, ESLint and production build passed. Vitest passed 114 tests, including all 108 earlier tests and six new cases. Edge passed 22 tests, skipped ten credentialed scenarios and reported zero failures. All four sample PDF pages were visually inspected. English title and task text extracted correctly. pypdf repeated the Bengali conjunct mapping warning. The install emitted development dependency deprecation warnings.
