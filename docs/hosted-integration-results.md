# Phase 5B hosted integration results

**Classification: Restricted staging ready.** No GitHub repository was created or pushed, and no Vercel or Render deployment was started. Hosted staging and public production remain unverified.

| Area | Evidence | Outcome |
| --- | --- | --- |
| Source baseline | Verified 387 release-candidate source files against the Phase 5A Final ZIP; reran the 128-test baseline and production build | Passed |
| Branding | Edge requested the ICO, SVG, PNG variants, Apple icon and social image from a local production build. The browser test checks title, exact description and page-specific metadata | Passed |
| Staging web access | Fixture-authenticated tests check allowlisted and unlisted identities on protected pages and APIs. A local production process with staging enabled and Clerk unconfigured denied the private API and kept the landing page reachable | Passed locally |
| Realtime restrictions | Local realtime process rejected an unlisted origin before upgrade, closed eight malformed-auth connections with code 1008, and returned 503 for deliberately unavailable fixture DB. A loopback notification case rejected an unlisted fixture identity | Passed locally |
| Clerk | Actual Backend API credential accepted a read-only request | Live provider check passed. Hosted sign-in, sessions, and webhooks pending |
| Neon | Read-only query over certificate-verified TLS found all 29 journal entries | Live provider check passed. Default branch unchanged |
| Vercel Blob | Actual token accepted a uniquely scoped read-only listing | Live provider check passed. Hosted private artifact access and cleanup pending |
| Gemini and GitHub | Names-only configuration check | Gemini disabled. GitHub App and webhook settings still incomplete |
| Hosted browser, runtimes and authenticated collaboration | Deployment authorization, isolated branch and disposable states unavailable | Not run against hosted services |

## Final checks

- Clean npm ci installed 593 packages. Type checking, lint and the local production build passed.
- Vitest passed 131 tests. Edge passed 27 and skipped 10 credential-dependent cases. Zero final test failures.
- npm audit reports six moderate findings including development dependencies. The production audit reports two moderate findings. Both report zero high and critical findings.
- Source scan looked for high-confidence credential signatures and exact configured secret values without emitting matches' contents. No findings. The working archive and configured checkout had no Git history to inspect.
- Local Edge landing page at 1440px transferred 187,723 encoded script bytes with zero Monaco or execution runtime asset requests. This compares with the 187,332-byte Phase 5A local reference. The real local screenshot is [in the archive](images/landing-phase5b.png). Hosted performance was not measured.

## Operator gate

Authorize the private repository and host actions, provision the isolated data and test accounts, and follow the [deployment guide](deployment-guide.md). The [environment matrix](production-environment.md) lists both hosts' settings. Missing configuration includes CLERK_WEBHOOK_SIGNING_SECRET, GITHUB_ENABLED, GITHUB_APP_SLUG, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_TOKEN_ENCRYPTION_KEY and GITHUB_WEBHOOK_SECRET. Leave AI_ENABLED disabled unless staging Gemini has been approved. Disposable browser states and test project/classroom IDs also remain pending.

All 73 audit IDs remain. No group changed status. Public release still requires hosted cross-account acceptance, durable all-client synchronization, offline recovery, private artifact and academic privacy verification, and an isolated rollback rehearsal.
