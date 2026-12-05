# Register the CodeSync GitHub App

Keep Clerk as the primary CodeSync login. Create a GitHub App with Metadata read, Contents read/write, Pull requests read/write, and optional Issues read. Repository creation requires Administration write and the initiating user's actual permission. Grant it only if operators intend to enable creation. Do not request Workflows write. Select repositories explicitly during installation and enable expiring user access tokens.

Set the user callback URL to `https://YOUR-HOST/api/github/callback`. For development it can be `http://localhost:3000/api/github/callback`. If using webhooks, set `https://YOUR-HOST/api/github/webhook`, subscribe to push, pull request, installation and installation repository changes, and configure a separate strong webhook secret. Authorization revocation events are sent by GitHub. The settings page includes the App installation link. Apply migrations 0023–0024 before enabling the feature.

Set `GITHUB_ENABLED=true`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `GITHUB_APP_SLUG`, and `GITHUB_TOKEN_ENCRYPTION_KEY`. The encryption key is a base64-encoded random 32-byte value. Set optional `GITHUB_WEBHOOK_SECRET` for signed events. Use the root `.env.local` for local development and the web service’s secret manager for deployment. Rotating the encryption key requires reconnecting accounts. These variables must remain server-only.

This architecture uses expiring GitHub App user-to-server tokens, which enforce the intersection of App installation permissions and the current GitHub user. No GitHub App private key or installation-token minting is needed for this flow. There is no multiline key to configure. Review the official GitHub App user authorization, refresh-token, and REST endpoint permission documentation during staging setup.

[GitHub App user authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [Refresh tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens)
