# Production and staging environment matrix

Configure values in each host dashboard. Local development reads one root .env.local. Injected process values take precedence. “Required for staging” means both hosts must use values from the same isolated environment.

| Variable | Vercel | Render | Value and source | Visibility |
| --- | --- | --- | --- | --- |
| DATABASE_URL | Required | Required | Certificate-verified PostgreSQL URL from the intended Neon branch. Use the exact staging target on both hosts. | Server secret |
| CLERK_SECRET_KEY | Required | Required | Backend secret from the same Clerk instance on both hosts. | Server secret |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | Required | — | Public Clerk key from that instance. | Browser |
| NEXT_PUBLIC_WS_URL | Required for realtime features | — | wss://YOUR-RENDER-SERVICE.onrender.com/documents | Browser |
| ALLOWED_ORIGINS | — | Required | Comma-separated exact HTTPS web origins. HTTP allowed for loopback only. | Server config |
| PORT | — | Host-injected | Render's listening port. Local sample defaults to 1234. | Server config |
| NODE_VERSION | Project setting | Blueprint value | Use Node 22, minimum 22.18.0. | Build config |
| CODESYNC_SITE_URL | Recommended | — | Canonical HTTPS origin for social metadata. Defaults to Vercel's injected host when available. | Server config, public output |
| CODESYNC_STAGING_MODE | Required for staging | Required for staging | true. Use it before starting any hosted staging deployment. | Server config |
| CODESYNC_STAGING_USER_IDS | Required for staging | Required for staging | Comma-separated Clerk user IDs from disposable accounts. A blank list denies application access. | Server-only |
| CLERK_WEBHOOK_SIGNING_SECRET | Required for Clerk webhook | — | Secret from the Clerk webhook endpoint for /api/clerk. | Server secret |
| BLOB_READ_WRITE_TOKEN | Required for private binary storage | — | Read/write token from the private Blob store. | Server secret |
| CODESYNC_SUPER_ADMIN_IDS | Optional to enable admin | — | Comma-separated trusted Clerk IDs from the staging instance. | Server-only |
| CODESYNC_VERSION | Optional | — | Release identifier displayed to operators. | Server config |
| CODESYNC_BINARY_MAX_BYTES, CODESYNC_PROJECT_STORAGE_BYTES | Optional | — | Integer byte ceilings, default 3145728 and 26214400. | Server config |
| CODESYNC_CHAT_ATTACHMENT_BYTES, CODESYNC_CHAT_STORAGE_BYTES | Optional | — | Integer byte ceilings, default 3145728 and 26214400. | Server config |
| CODESYNC_CHAT_MESSAGES_PER_MINUTE | Optional | Optional | Integer send limit; match both hosts. Default 20. | Server config |
| CODESYNC_SNAPSHOT_LIMIT | Optional | — | Retained checkpoint count, default 20. | Server config |
| CODESYNC_REPLAY_ENABLED, CODESYNC_REPLAY_CHECKPOINTS, CODESYNC_REPLAY_RETENTION_DAYS, CODESYNC_REPLAY_INTERVAL_SECONDS | Optional | Optional | Boolean plus numeric limits; match both hosts. Defaults true, 80, 30 and 120. | Server config |
| AI_ENABLED | Optional | — | false until staging Gemini acceptance. | Server config |
| GEMINI_API_KEY, GEMINI_MODEL | Required when AI is enabled | — | Gemini developer API key and a model available to the project's quota tier. | Key secret, model server config |
| AI_DAILY_REQUEST_LIMIT, AI_MONTHLY_REQUEST_LIMIT, AI_GLOBAL_DAILY_REQUEST_LIMIT, AI_MAX_CONTEXT_CHARACTERS, AI_MAX_OUTPUT_TOKENS | Optional | — | Integer limits defaulting to 12, 100, 100, 16000, 1800. | Server config |
| GITHUB_ENABLED | Optional | — | false until a disposable integration is configured. | Server config |
| GITHUB_APP_SLUG, GITHUB_CLIENT_ID | Required when GitHub is enabled | — | App slug and OAuth client ID from GitHub App settings. | Server config |
| GITHUB_CLIENT_SECRET, GITHUB_TOKEN_ENCRYPTION_KEY | Required when GitHub is enabled | — | GitHub App client secret and base64 encoding of exactly 32 key bytes. Preserve the existing key for existing encrypted records. | Server secrets |
| GITHUB_CALLBACK_URL | Required when GitHub is enabled | — | Exact HTTPS Vercel URL ending in /api/github/callback. | Server config |
| GITHUB_WEBHOOK_SECRET | Required for GitHub webhook | — | Matching GitHub App signing secret for /api/github/webhook. | Server secret |

## Local or maintenance-only settings

- Maintenance accepts DATABASE_URL, BLOB_READ_WRITE_TOKEN, optional BLOB_CLEANUP_CURSOR, CODESYNC_AI_USAGE_RETENTION_DAYS and the replay settings above. Use a separate controlled runner.
- Browser regression settings are PLAYWRIGHT_PORT, PLAYWRIGHT_BASE_URL, PLAYWRIGHT_CHANNEL, OWNER_STORAGE_STATE, EDITOR_STORAGE_STATE, ADMIN_STORAGE_STATE, FACULTY_STORAGE_STATE, GITHUB_E2E_STORAGE_STATE, TEST_PROJECT_ID, TEST_CLASSROOM_ID and CODESYNC_LIVE_AI_TEST.
- Local realtime checks accept CODESYNC_TEST_WS, CODESYNC_TEST_ORIGIN, CODESYNC_TEST_CONNECTIONS, CODESYNC_TEST_DOCUMENT and CODESYNC_TEST_TOKEN. Keep tokens outside Git. Academic fixtures can be written to CODESYNC_ACADEMIC_SAMPLE_DIR.
- NODE_ENV and VERCEL_URL are framework/host injected. The latter can supply public metadata when a canonical site origin is unset.
