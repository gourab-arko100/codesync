# Render realtime setup

Use **New → Blueprint** and select the authorized repository, or configure **New → Web Service** manually with these settings.

| Setting | Value |
| --- | --- |
| Root Directory | Repository root, leave blank |
| Runtime | Native Node |
| Build Command | `npm ci` |
| Start Command | `npm run start -w @codesync/realtime` |
| Node version | `22.18.0` via NODE_VERSION |
| Health Check Path | `/health` |
| Instances | One |
| Shutdown allowance | 30 seconds in the Blueprint |

Add DATABASE_URL, CLERK_SECRET_KEY, ALLOWED_ORIGINS and the staging variables listed in the [environment matrix](production-environment.md). Render injects PORT. CodeSync listens on 0.0.0.0, drains Hocuspocus on shutdown, and closes the messaging, events and notification servers. Local shutdown behavior is not evidence of hosted recovery.

Copy the assigned HTTPS URL, then configure Vercel with `wss://<that-host>/documents`. Set ALLOWED_ORIGINS to the exact Vercel HTTPS origin, with no wildcard, path or trailing slash. Keep local HTTP origins for local development only. Open `/health`. Verify `/documents`, `/events`, `/messaging` and `/notifications` from the staging client. If a socket closes during startup, check Render logs for health, cold starts, origin mismatch and Clerk instance mismatch. [Render WebSockets](https://render.com/docs/websocket)
