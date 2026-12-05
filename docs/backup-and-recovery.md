# Backup and recovery

Before migrations or a release, use the Neon dashboard to verify the destination branch, available restore history and recovery capability. Capture a protected backup or isolated branch appropriate to the actual plan. Use a matching Blob store or maintain a private export of the required objects and a manifest of their references. Test restore in a disposable branch before relying on it.

From the checkout configured for the intended isolated database, run `npm ci`, `npm run phase4b:preflight` and `npm run db:migrate`. The current release adds no migrations. Do not rerun SQL manually, reset, truncate or automatically repair a failed migration. Record the migration ID and sanitized error category, stop deployment, and compare journal state and schema before retrying.

For app rollback, roll back Vercel and Render to known compatible revisions together and verify host variables, both health endpoints and WSS. If schema compatibility is uncertain, stop writes and verify a restored branch before changing traffic. Retain the same existing token encryption key when moving encrypted records. Rotate compromised credentials through the provider and host secret dashboards and test on staging first.

Use provider logs and status codes for incident investigation. Keep private source, messages, secrets and grades out of logs. Use maintenance dry-runs first, and delete only confirmed unreferenced staging artifacts. Recovery timings and provider backup retention must be measured on the operator's plan.
