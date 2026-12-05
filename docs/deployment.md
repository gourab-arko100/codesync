# Deployment

1. Create an isolated Neon PostgreSQL database and Clerk instance. Populate the root `.env.local` or the migration process environment with their connection details and run `npm run db:migrate`.
2. Import the repo into Render using `render.yaml`. Supply database and Clerk secrets and set `ALLOWED_ORIGINS` to the exact deployed web origin. Render hosts both WebSocket paths on one service.
3. In Vercel, point the project root at `apps/web` and enable source access outside the root directory for the npm workspaces. Set the web and shared variables from the [root template](../.env.example) in the Vercel dashboard. Replace the local WebSocket URL with the Render WSS URL ending in `/documents`.
4. Configure Clerk's sign-in methods and trusted domains. Configure the webhook URL ending in `/api/clerk` for deletion events if needed.
5. Verify sign-in, actual two-account editing, access revocation and persistence against the intended deployment before inviting users. Verify provider plan availability and current pricing directly before creating hosted services.

Vercel and Render use their own injected environment variables and can build or start without a physical `.env.local`. Set shared database and Clerk credentials on both services. Set web-only integration secrets on Vercel and `ALLOWED_ORIGINS` on Render. Render supplies its own `PORT`. Hosted process variables override any local file values.

Cold starts can delay initial connections. The browser retries failed event connections with backoff. The deployed service should stay at one instance for this implementation.

Apply migration 0001 first and update both services together. Older service versions do not filter Trash. The application and realtime environment variables are unchanged. PLAYWRIGHT_PORT can override port 3100 for local test runs.

Stop older writers before applying migration 0002, then update both services together. Set BLOB_READ_WRITE_TOKEN only on the web deployment if binary storage is required. Existing text features use the existing configuration.

For Phase 1D, stop old writers, apply migration 0003_messaging and deploy both services together. Configure ALLOWED_ORIGINS for the existing collaboration server and use the existing private Blob web token if attachments are enabled. Proxy /messaging to the same realtime service. Keep one realtime instance for shared typing and presence.

Phase 1E uses migration 0004_project_lifecycle. Stop earlier writers, apply npm run db:migrate, then deploy both services. No new environment variables are required. Existing private Blob configuration is needed to duplicate projects containing binary assets.

## Upgrading to Phase 1F

Back up PostgreSQL and retain the private Blob store. Run npm run db:migrate with the target DATABASE_URL available through the root `.env.local` or the environment. Migration 0005 adds Phase 1F tables and backfills task ordering without inventing legacy completion dates. Migration 0006 adds file lineage. Apply both migrations before rolling out the new web and realtime builds. Deploy both against the same database and Clerk instance.

Optionally set CODESYNC_SNAPSHOT_LIMIT on the web service to 3–30. The default is 20. The existing private BLOB_READ_WRITE_TOKEN is needed for task attachments and historical binary reads. Check text-only snapshots and a private binary restore in staging, then use the browser instructions in [testing](testing.md).

## Phase 1G rollout

Apply migrations 0007 and 0008 using npm run db:migrate before deploying web and realtime together. Configure the optional CODESYNC_SUPER_ADMIN_IDS in the web environment as a comma-separated list of trusted Clerk IDs. CODESYNC_VERSION labels the deployment in the administration view. Keep the existing allowed origin list and token configuration. Permit the /notifications WebSocket path and monitor /api/health and /health over HTTPS.

Use the restricted runner described in [operations](operations.md) for scheduled reminders and maintenance. Provider cleanup still requires the existing private BLOB_READ_WRITE_TOKEN. Do not run destructive maintenance against a production database until a reviewed dry run and backup are in place.

## Phase 2A rollout

Apply migrations 0009 and 0010 after Phase 1G and before deploying the new web service. They add AI and viva persistence and deterministic message ordering. Configure Gemini only on the web service. Keep AI_ENABLED=false until the operator has verified the selected model, region, quota, data handling, and account settings. Start with the conservative defaults in the root `.env.example`. See [Gemini configuration](gemini-integration.md).

## Phase 2B rollout

Run npm run db:migrate after Phase 2A before deploying the new web and realtime services. Migrations 0011 through 0015 add review, replay, debugging, activity links, the replay retention index, base asset fingerprints, and short-lived suggestion verification state. Both services use the same migrated PostgreSQL. The root template lists the optional replay limits.

Use npm run platform:maintenance -- replay to inspect expired checkpoint candidates. Add --apply only after reviewing the dry run. Replay recordings consume database storage. Use the [replay guide](code-replay.md) to choose interval, count and retention limits.

## Phase 2C rollout

Run `npm ci` and `npm run db:migrate` against the target PostgreSQL database before deploying the updated services. Migration 0016 creates the academic tables and membership cleanup trigger. PDF assets are bundled using Next output tracing. Existing Blob configuration is needed only to read private binaries or retain ZIPs. Gemini and the existing AI consent flow remain optional. Check the deployment's response size and execution duration caps with a realistically sized synthetic archive before enabling retention for a class.

## Phase 3A rollout

Run `npm ci` and apply migrations 0017–0022 using `npm run db:migrate` before deploying the updated web and maintenance code. Existing service configuration is sufficient. Classroom artifacts are private PostgreSQL byte arrays under per-attempt and classroom capacity limits. Phase 2C private Blob can still supply source binaries as described in its documentation. Test artifact sizes against your deployment's response limits. Enable the existing reminders maintenance job for scheduled academic notices with your regular job runner.

## Phase 3B rollout

Run `npm ci` and apply migrations 0023–0024 with `npm run db:migrate` before enabling GitHub. Keep the feature disabled where no GitHub App has been registered. Configure only the web service as described in [GitHub App setup](github-app-setup.md). The sharing and arbitrary code execution boundaries of earlier phases remain in place. Validate the configured callback, permissions, token renewal and webhook delivery using synthetic repositories in Phase 4B.

## Phase 3C rollout

Run `npm ci` and `npm run build`. Existing runtime preparation copies the esbuild, Pyodide and SQLite browser assets. The existing migration command still applies earlier migrations through 0024. Phase 3C adds no production variables or migration. Keep remote compilation out of the app and realtime deployment. See [runtime architecture](runtime-architecture.md) for hosting details.

## Phase 4A rollout

Run `npm ci` and `npm run db:migrate` against the intended staging database before deploying. The 0025 policy defaults to enabled to preserve existing integrations, and the environment flag independently controls provider configuration. The optional `CODESYNC_AI_USAGE_RETENTION_DAYS` is read by the maintenance process, defaults to 90, and accepts 35–365. Apply the [integration plan](phase-4b-integration-plan.md) before opening access.


## Phase 4B host configuration

| Host | Required | Optional |
| --- | --- | --- |
| Vercel web | DATABASE_URL, CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, NEXT_PUBLIC_WS_URL | CLERK_WEBHOOK_SIGNING_SECRET, BLOB_READ_WRITE_TOKEN, CODESYNC_BINARY_MAX_BYTES, CODESYNC_PROJECT_STORAGE_BYTES, CODESYNC_CHAT_ATTACHMENT_BYTES, CODESYNC_CHAT_STORAGE_BYTES, CODESYNC_CHAT_MESSAGES_PER_MINUTE, CODESYNC_SNAPSHOT_LIMIT, CODESYNC_SUPER_ADMIN_IDS, CODESYNC_VERSION, CODESYNC_REPLAY_ENABLED, CODESYNC_REPLAY_CHECKPOINTS, CODESYNC_REPLAY_RETENTION_DAYS, CODESYNC_REPLAY_INTERVAL_SECONDS, AI_ENABLED, GEMINI_API_KEY, GEMINI_MODEL, AI_DAILY_REQUEST_LIMIT, AI_MONTHLY_REQUEST_LIMIT, AI_GLOBAL_DAILY_REQUEST_LIMIT, AI_MAX_CONTEXT_CHARACTERS, AI_MAX_OUTPUT_TOKENS, GITHUB_ENABLED, GITHUB_APP_SLUG, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_CALLBACK_URL, GITHUB_TOKEN_ENCRYPTION_KEY, GITHUB_WEBHOOK_SECRET |
| Render realtime | DATABASE_URL, CLERK_SECRET_KEY, ALLOWED_ORIGINS; PORT supplied by Render | CODESYNC_CHAT_MESSAGES_PER_MINUTE, CODESYNC_REPLAY_ENABLED, CODESYNC_REPLAY_CHECKPOINTS, CODESYNC_REPLAY_RETENTION_DAYS, CODESYNC_REPLAY_INTERVAL_SECONDS |
| Maintenance runner | DATABASE_URL | BLOB_READ_WRITE_TOKEN, BLOB_CLEANUP_CURSOR, CODESYNC_AI_USAGE_RETENTION_DAYS, replay variables above |

Use `wss://<render-host>/documents` for NEXT_PUBLIC_WS_URL and the exact `https://<vercel-host>` origin for ALLOWED_ORIGINS. Provision Clerk's same instance on both hosts and authorize the web domain. Use the web URLs `/api/clerk`, `/api/github/callback` and `/api/github/webhook` for the corresponding provider settings. Probe web `/api/health` and realtime `/health`.

Back up the target branch and test upgrades on isolated data before running migrations from a controlled runner. Existing credentials need no edit to suppress the node-postgres warning for ordinary sslmode=require URLs. The application and migration commands make the existing full certificate and hostname verification explicit. If a release fails, roll back both application revisions together after checking schema compatibility. If data recovery is necessary, verify a restored branch before redirecting traffic. No migration was added in Phase 4B. Phase 5B owns public deployment.

Use bounded workloads and check each host's quota before testing. The project has no unconditional free-capacity guarantee. Keep Gemini production use disabled until quota behavior and approved model availability are verified.
