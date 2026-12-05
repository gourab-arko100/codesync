# Phase 4B integration results

Verified December 5, 2026. The configured checkout and its environment file were left untouched. Neon checks used a read-only transaction. The only provider mutation was creation and cleanup of one uniquely scoped synthetic Blob.

## External checks

| Feature | Environment and credentials | Procedure and expectation | Result |
| --- | --- | --- | --- |
| Clerk credential | Configured instance, actual key | Call Backend API user count without exposing results or account records | Live integration passed. The API accepted the key. Registration, OAuth, suspension, account switching and webhook delivery remain pending. |
| Neon schema | Configured default branch, actual credential | Compare the Drizzle journal and database catalog to the release inside a read-only transaction | Live integration passed. 29 migration hashes, 90 tables and 95 named indexes matched. Writes, pooling load and recovery remain pending. |
| Neon TLS | Actual credential, read-only SELECT | Preserve certificate and hostname verification and clear the PostgreSQL compatibility warning | Failed and fixed. The original mode emitted a warning. Runtime and migration config now normalize ordinary require to verify-full. The live connection was TLS-authorized and the warning cleared. |
| Private Vercel Blob | Configured store, actual token | Upload unique synthetic text as private, compare authenticated bytes, deny unsigned download and clean up only the probe | Live integration passed. All four checks passed. Application attachment authorization, quotas and reference retention still require live staging. |
| Gemini | Key and model present; feature disabled | Run bounded synthetic assistant and viva requests once staging is enabled | Blocked by missing configuration. No live requests or billing changes. |
| GitHub App and webhook | Configuration incomplete | Test disposable App authorization, repository, signing and non-force push | Blocked by missing configuration. Provider fixture tests passed. |
| Hosted realtime | No disposable hosted browser states | Verify WSS, Clerk claims, allowed origins and reconnect | Not tested. |

## Local and fixture checks

| Feature | Environment and credentials | Procedure and expectation | Result |
| --- | --- | --- | --- |
| Local realtime process | Actual local process, synthetic secret and deliberately unavailable DB | Health should return 503. Eight malformed-auth clients should receive policy closes | Local integration passed. Eight closes returned 1008. No authenticated capacity claim. |
| Realtime document access | PGlite with actual authorization query | Reject stale role, suspended user, expired token, cross-project access and retired document | Failed and fixed. The previous sync hook checked project state and depended on a later membership timer. Sync now rechecks current scope before processing frames. The regression verifies downgrade, suspension, expiry, retirement and cross-project denial. Idle and in-flight races still require staging acceptance. |
| Collaboration, messaging, notifications | Loopback sockets and synthetic actors | Synchronize separate Yjs providers and check message persistence, reconnect and scoped notifications | Fixture-based test passed. Two authenticated Clerk users, offline recovery and cross-client save acknowledgment are pending. |
| Browser authorization | Edge, local production build, no Clerk state | Exercise public pages and reject anonymous access to private workspace, project, messaging, academic and integration routes | Local integration passed. |
| Authenticated workspace, classroom, tasks and administrator | No disposable browser states or isolated Neon branch | Execute signed-in writes, invite, collaborate, submit and grade, revoke access and recover data | Blocked by missing configuration. Ten credential-dependent browser cases skipped. |
| Execution and preview | Edge, actual browser runtime assets | Run JS, TS, Python and SQLite, check imports, stdin, timeouts, output limits, isolation and linked HTML pages | Local integration passed. Additional languages remain editing-only. |
| Project work, reviews and replay | PGlite, synthetic actors and records | Exercise concurrent task order, history, review authorization, immutable revision, stale suggestions and private debugging scope | Fixture-based test passed. |
| Classroom and administration | PGlite, synthetic users | Check scoped approvals, ownership handoff, immutable submissions, private feedback, grade publication and restricted platform operations | Fixture-based test passed. Live workflow and privacy acceptance remain pending. |
| Academic reports and ZIP | Synthetic artifacts, Poppler and pypdf | Check manifest integrity and rendering; extract logical English and Bengali | Fixture-based test passed for artifact generation and integrity. Failed and unresolved for exact Bengali extraction. Four pages were visually inspected; English extraction matched. |
| Shared save barrier | Local file and Yjs fixtures | Prove a coordinated cross-client save and protect destructive operations | Not implemented. Requesting-session ZIP verification and current destructive-operation restrictions remain in place. |

## Configuration and remaining acceptance

- Configure CLERK_WEBHOOK_SIGNING_SECRET for the isolated Clerk user.deleted endpoint.
- Set AI_ENABLED=true only for the approved staged Gemini run. The configured model and quota still need verification.
- Configure GITHUB_ENABLED, GITHUB_APP_SLUG, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_TOKEN_ENCRYPTION_KEY and GITHUB_WEBHOOK_SECRET as applicable. Confirm GITHUB_CALLBACK_URL matches the staging App. Follow [GitHub setup](github-app-setup.md).
- Prepare OWNER_STORAGE_STATE, EDITOR_STORAGE_STATE, FACULTY_STORAGE_STATE, ADMIN_STORAGE_STATE and GITHUB_E2E_STORAGE_STATE as applicable, and seed TEST_PROJECT_ID and TEST_CLASSROOM_ID on isolated staging. CODESYNC_SUPER_ADMIN_IDS is present; authorization was not verified live.
- Follow the [isolated staging procedure](phase-4b-integration-plan.md) for authenticated writes, multi-user browser checks, recovery and capacity.

Clean offline install (594 packages), type checking, lint and production build passed. Vitest passed 124 tests in 17 files. Microsoft Edge passed 23 browser tests, skipped 10 for missing credentialed fixtures and reported no test failures. Phase 4B is incomplete. No new dependencies, environment variables or migrations were introduced. See the [release blockers](release-blockers.md).
