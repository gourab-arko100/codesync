# Phase 5A regression results

| Check | Result |
| --- | --- |
| Clean npm ci | Passed on Node 22.18.0. Installed 593 packages. |
| TypeScript and lint | Passed. |
| Vitest | 125 passed in 17 files. No final failures. |
| Next production build | Passed. 35 static pages generated. |
| Playwright in Edge | 25 passed and 10 skipped on a local production build. Skips require disposable Clerk browser states and, for provider workflows, staged integrations. |
| Realtime process | Eight malformed-auth connections closed with code 1008. With a deliberately unreachable fixture DB, /health returned 503. Client-local smoke timings were 14–20 ms to connect and 26–33 ms to close. |
| Academic artifacts | Four pages visually inspected, exact English extraction passed, exact Bengali extraction failed. The synthetic submission ZIP's nine entries passed CRC checks and the application fixture verified its manifest. |
| Non-destructive live providers | Clerk Backend API request, scoped Blob list, and Neon read-only migration count/TLS passed. Neon reported 29 migrations. Gemini and GitHub were disabled. Authenticated multi-user staging remained unavailable. |

## npm advisory results

The npm report counts affected packages and their dependency chains.

| Scope | Baseline | Phase 5A |
| --- | --- | --- |
| All dependencies | 19 (1 critical, 6 high, 12 moderate) | 8 (0 critical, 1 high, 7 moderate) |
| Production dependencies | 8 (0 critical, 5 high, 3 moderate) | 4 (0 critical, 1 high, 3 moderate) |

Vitest is 4.1.12, Vite is 7.3.8, and the older nested Zod is deduplicated to 4.6.7. Monaco's bundled DOMPurify remains the high finding. The other production findings include the signing library chain used by Clerk. Development tooling advisories remain in the Drizzle Kit chain. There is no present evidence that provider-backed live application workflows pass with these dependency changes. The lockfile changed. No new direct dependencies, environment variables or migrations were added.
