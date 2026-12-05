# GitHub security

GitHub requests use official Octokit endpoints. Repository identifiers and Git paths are validated, and authenticated fetches reject redirects. PKCE and a one-use database state bind the OAuth callback to the initiating Clerk account. Tokens use AES-256-GCM with account-specific associated data. The browser receives only safe account and repository metadata. Disconnect removes local credentials and projects remain intact. Revoke the App at GitHub to remove provider-side authorization.

Webhook delivery uses a bounded body, SHA-256 HMAC validation and persisted replay deduplication. Push status updates require an exact linked repository, branch and installation match. Webhooks do not write project files or publish private CodeSync content. Refresh status if delivery was interrupted. Provider errors are summarized without exposing credential headers or bodies.

The integration excludes common credential paths and scans stage, commit and pull text for likely secrets. Environment examples are eligible when free of recognized credential patterns. Workflow writes are blocked. Heuristic scanning cannot find all credentials or secrets in binary files. Never place private academic or personal exports in project source intended for GitHub. Private reports, grades, messages, AI and viva records and classroom artifacts are outside the source tree.
