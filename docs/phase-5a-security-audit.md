# Phase 5A security audit

| Area | Evidence and decision |
| --- | --- |
| Destructive source operations | Full and replacement snapshot restore and colliding ZIP replacement could retire live IDs while another writer had access. These paths now check for another writer under the project write lock before mutation. Snapshot restore to a new path and ZIP rename/skip still work. GitHub retains its existing shared replacement guard. |
| Sync and revocation | The previous per-frame authorization gate is retained. Unexpected database errors in that gate close the connection with a generic error. Hocuspocus buffers at most 512 KiB and 48 pre-authenticated messages per socket and allows ten pending documents. Authentication has an eight-second deadline. |
| Browser policy | Inline script attributes are forbidden. Private routes receive noindex; API resources receive same-origin cross-origin resource policy. Existing frame, MIME, permissions, referrer, HSTS and sandbox controls remain. Full script, style and connection policies still require credentialed Clerk, Monaco, Blob and WSS acceptance. |
| Access, injection and file handling | Reviewed authorization gates, origin checks, Yjs membership, ZIP expansion and traversal checks, parameterized database access and resource bounds. Fixture and signed-out browser coverage is documented in the regression report. A comprehensive authenticated penetration assessment remains open. |
| Dependency review | Updated Vitest and Vite to maintained compatible releases, and resolved the older nested Zod version to the patched installed version. The Monaco distribution bundles DOMPurify; changing the package dependency alone would leave the browser asset unchanged. See the final audit counts in the regression results. |

Release blockers remain for hosted identity, all-client persisted acknowledgments, offline recovery and authorization transition races, shared destructive workflows, and residual dependencies. No public deployment was attempted.

The release candidate replaces the vendored AMD and ESM Monaco sanitizers. The remaining production registry findings are the Standard Webhooks and StableLib chain. The installed Clerk verifier invokes the HMAC Webhook class. The advisory concerns the separate asymmetric Ed25519 class, which the CodeSync Clerk webhook route does not call. Signed webhook acceptance and ongoing dependency review remain open.
