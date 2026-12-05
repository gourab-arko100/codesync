# Phase 4B integration plan

## Operator setup

1. Extract the release and use Node.js 22.18 or later and npm 10 or later. Run `npm ci`. Copy the root `.env.example` to `.env.local` for local staging. For hosted staging, inject each service’s configuration through its host.
2. Create a disposable Neon PostgreSQL database and give both services its `DATABASE_URL`. Back up the staging branch before applying `npm run db:migrate` through 0028. Verify a seeded Phase 3C database upgrades without losing accounts, reports, submissions, grades or GitHub links.
3. Create a Clerk development instance. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` on both server processes as applicable, and `CLERK_WEBHOOK_SIGNING_SECRET` on the web service. Configure sign-in methods and trusted origins in Clerk. Use disposable synthetic users for deletion and suspension. Configure an administrator with the existing bootstrap setting.
4. Give the web service `BLOB_READ_WRITE_TOKEN` for a dedicated private Blob store. Set `GEMINI_API_KEY` and `GEMINI_MODEL` for a quota-limited staging Google account. Exercise AI with synthetic source and keep code-context review enabled.
5. Register a GitHub App with selected personal/organization repositories and expiring user tokens. Configure `GITHUB_ENABLED`, `GITHUB_APP_SLUG`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `GITHUB_TOKEN_ENCRYPTION_KEY`, and `GITHUB_WEBHOOK_SECRET`. Use the separate callback and webhook endpoints documented in the [GitHub App guide](github-app-setup.md). Enable Metadata read, Contents read/write, Pull requests read/write, and narrowly scoped optional permissions.
6. Start `npm run realtime` and `npm run dev` in separate terminals. Configure `NEXT_PUBLIC_WS_URL` and the realtime `ALLOWED_ORIGINS`. Use a dedicated WSS host with authenticated WebSocket routes for staging. Schedule platform maintenance and set optional `CODESYNC_AI_USAGE_RETENTION_DAYS` where the retention job runs.
7. Leave remote compilers disabled until a separate disposable sandbox host can prove CPU, memory, filesystem, network, process and cleanup controls. See [remote execution](remote-execution-setup.md).

Use secret-manager entries with scoped access. Keep saved browser sessions and provider credentials outside source, archives, screenshots and fixture data.

## Automated and manual acceptance

Use two unrelated accounts, two same-project collaborators with different roles, an owner, an administrator, a moderator, an instructor, a TA and two students. Give synthetic source, records and binary artifacts unique markers so access can be verified without exposing real data.

| Workflow | Action and expected outcome |
| --- | --- |
| Clerk and account lifecycle | Run configured email and OAuth flows. Switch accounts between tabs and inspect cache cleanup. Suspend a synthetic account and remove project membership during an active socket. Neither account may continue reading or writing scope that it lost. Use recent auth and inspect account deletion retries and preserved official records. |
| Collaboration and recovery | Concurrently edit the same file, move a folder, retry a file save after connection loss, and verify persisted content. Restore a checkpoint and reconnect a stale tab. Confirm replaced document IDs stay retired. Keep destructive shared pulls restricted while a full flush protocol remains open. |
| Private Blob | Upload and round-trip synthetic images and PDF, task/chat attachments, ZIP imports, retained archives and snapshot assets. Confirm unauthorized, expired and revoked requests fail. Run maintenance dry-run and cleanup on test orphans only. Verify referenced snapshots and official attempts survive. |
| Classroom | Enroll a team, publish an assignment, submit a validated checkpoint twice with the same request, then grade and revise it. Verify one retained attempt, correct receipt/bytes, team roster history, private marks, deadline extension delivery and formula-safe gradebook output. |
| Academic report | Generate a shareable report, grant and revoke one recipient, and verify both cross-project denial and no access after membership loss. Confirm reports with identifiers/private debugging cannot be shared and that downloads agree with the preview. |
| Gemini | Review provider context before sending, verify secret masking on synthetic data, stream and cancel a response, exercise quota and errors, and verify exclusive access to private history. Pause and resume viva while switching tabs or reloading. |
| GitHub | Connect/revoke the App, verify token rotation and install selection, create a private test repo, stage/push, run a stale/protected branch scenario, preview and apply safe pulls, and verify signed webhook deduplication. Pause integration in administration, verify new operations stop, and verify account disconnection still works. |
| Runtime and isolation | Verify real JS/TS/Python/SQLite on staging in Edge and another supported browser. Confirm sandbox networking rejects synthetic controlled endpoints, storage stays isolated, runaway jobs terminate and official grades are unaffected. |
| Capacity and recovery | Exercise bounded authenticated WebSocket and database load in staging. Measure latency, Blob storage, DB connections, archive limits and memory on low-resource clients. Restore a backup and verify a retained report, ZIP and official artifact against recorded contents. |

Run the repository test commands with ephemeral browser authentication states only after operator setup. Missing DB columns usually mean the migration ran against a different URL. Clerk callback failures usually indicate an origin or session mismatch. Blob 403s require checking private access and configuration. GitHub 403s require checking App permissions, install membership and the administrator pause. Realtime failures require validating the WSS URL, allowed origins and Clerk identity. Document each expected and actual result, and capture failure artifacts with synthetic data only.

After migration, verify same-account settings sync on two devices, reject stale shared suite updates, and confirm that discovery rate limits agree across two web processes. Use two independent authenticated editors to check saved ZIP contents during pending edits and record the remaining offline-client behavior.


## Reproduce pending authenticated checks

1. In Neon, create an isolated branch from synthetic data. Use a separate checkout and set its root `.env.local` to the branch URL. Confirm the target in the Neon dashboard before running `npm run db:migrate`. Leave the default branch and the operator checkout unchanged.
2. Create isolated Clerk owner, editor, instructor, student and administrator accounts. In Clerk Dashboard, open Users, select the disposable administrator and copy its User ID into `CODESYNC_SUPER_ADMIN_IDS`. Use a private disposable Blob store and repository.
3. Run `npm run phase4b:preflight`, `npm run realtime` and `npm run dev`. Allow the chosen web origin in Clerk and realtime. Run `npx playwright codegen --save-storage=../owner-test-state.json http://localhost:3000/sign-in`, sign in as the owner, wait for the dashboard, then close the window. Repeat for the other disposable users with distinct filenames. Put the absolute state paths in the relevant staging variables. Keep those files outside the checkout.
4. Set `PLAYWRIGHT_BASE_URL=http://localhost:3000`, add the seeded `TEST_PROJECT_ID` and `TEST_CLASSROOM_ID`, and run `npm run test:e2e -- --workers=1`. Follow the acceptance table for manual write, downgrade, reconnect, offline recovery, and artifact checks. Use hosted endpoint URLs for signed Clerk and GitHub webhook delivery.
