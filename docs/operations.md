# Platform operations

Apply migrations 0007 and 0008 on top of the previous versions using npm run db:migrate. Migration 0007 creates platform tables, installs notification and reporting triggers and copies existing message reports into the queue. Migration 0008 adds account lifecycle, storage retry and active-owner safeguards. Back up PostgreSQL and use the same migrated database for web and realtime.

Set DATABASE_URL in the root `.env.local` or in the maintenance process environment. Use a restricted deployment runner with database credentials. Do not run maintenance from browsers or make the commands public. The following commands default to dry-run.

```powershell
npm run platform:maintenance -- reminders
npm run platform:maintenance -- retention
npm run platform:maintenance -- integrity
npm run platform:maintenance -- storage
```

Add --apply to reminders, retention or storage to commit changes. For a scheduler, run reminders --apply hourly and retention --apply daily from a trusted runner. Integrity remains read-only. Storage --apply stages bounded jobs and, when BLOB_READ_WRITE_TOKEN is configured, attempts provider deletes. A dry-run lists counts and leaves the objects unchanged. No deployment scheduler was created.

Web /api/health and realtime /health expose only a status field. Unavailable databases return HTTP 503. The administration overview has a bounded realtime readiness probe, service uptime, release label, last completed maintenance run and private Blob configuration status. It does not probe provider bytes or collect fleet-wide error rates. A process log reports failed job types without secrets. Apply explicit backup, rotation and incident procedures for a hosted rollout.

With no credential changes, standard local setup is npm ci, the root `.env.local`, npm run db:migrate, npm run realtime and npm run dev. Use distinct Clerk and private Blob resources for staging.
