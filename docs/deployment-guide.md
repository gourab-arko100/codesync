# CodeSync restricted deployment guide

The application is prepared for restricted staging. Public access remains gated by the [release blockers](release-blockers.md). Obtain operator approval before connecting a repository, creating services or starting a deployment.

1. Extract the credential-free release to a new directory. Create an empty **private** GitHub repository. From the extracted root, run the PowerShell commands below only after repository approval.
2. Provision an isolated Neon branch, disposable Clerk accounts, separate or isolated private Blob storage, and an optional disposable GitHub repository. Follow [staging setup](staging-setup.md).
3. Back up the intended staging branch, verify the selected database in the Neon dashboard, and apply the existing migrations. See [backup and recovery](backup-and-recovery.md).
4. Deploy realtime using [Render setup](render-setup.md) and record its HTTPS host. Configure the [web deployment](vercel-setup.md) with the corresponding WSS endpoint ending in /documents.
5. Once Vercel assigns the real URL, add its exact origin to Render's ALLOWED_ORIGINS. Deploy Render again if needed. Confirm Clerk allowed domains, callback and webhook URLs before opening a browser session.
6. Verify both health endpoints, then run the [hosted acceptance checklist](staging-setup.md). A healthy endpoint or build alone does not establish readiness.

```powershell
git init -b main
git status --short --ignored
git add .
git diff --cached --name-only
git commit -m "Prepare CodeSync restricted staging"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-PRIVATE-REPO.git
git push -u origin main
```

Before committing, inspect staged filenames for local environment files, browser states, private artifacts and logs. The archive has no Git history. Keep provider secrets in host dashboards, and use the existing centralized local configuration for development.

## Hosting limits checked December 5, 2026

- Vercel Hobby is for personal, non-commercial use. Vercel Functions default to 4.5 MB request and buffered-response limits and impose execution-duration limits. CodeSync's local archive limit can exceed the function payload limit, so verify large-artifact paths and use smaller staging fixtures. Hobby Blob lists 1 GB storage, 10 GB transfer, 10,000 simple and 2,000 advanced operations included. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Function limits](https://vercel.com/docs/functions/limitations) · [Blob quotas](https://vercel.com/docs/vercel-blob/usage-and-pricing)
- Render Free can spin down after 15 minutes without inbound traffic. Free workspaces receive 750 instance hours per month. The local filesystem is ephemeral. Test cold starts and reconnects against a single instance and never rely on local disk for durable data. [Render Free](https://render.com/docs/free)
- The Neon Free plan update lists 1 GB storage per project and a six-hour instant restore window. Verify applicable limits and the available restore window in the project dashboard. [Neon Free plan update](https://neon.com/blog/neon-free-plan-1-gb-per-project)
- Clerk Hobby lists 50,000 monthly retained users per app. Review production-domain eligibility, log retention and authentication features for the specific account. [Clerk pricing](https://clerk.com/pricing)
- Gemini quotas vary by model and Google Cloud project. Check the approved project's quota before enabling. GitHub limits depend on the token and may include secondary limits. [Gemini API limits](https://ai.google.dev/gemini-api/docs/rate-limits) · [GitHub App limits](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/rate-limits-for-github-apps)
