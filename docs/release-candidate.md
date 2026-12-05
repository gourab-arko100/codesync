# Phase 5A release candidate

Public deployment is blocked. Restricted staging is suitable with disposable accounts and data, an isolated Neon branch, one realtime instance, and the existing shared destructive-operation restrictions. The operator's default production database was used only for read-only connection verification. No external resource was modified.

## Collaboration

The editor distinguishes transport synchronization from persisted confirmation. A dirty editor sends a SHA-256 fingerprint of its current complete Yjs update only after transport synchronization. Realtime rechecks document and membership access and acknowledges only when the committed database row decodes to the same revision. IDB hydration marks local recovered updates pending. A delayed acknowledgment for an earlier generation cannot clear a newer one. Local drafts can be downloaded while the account still has access. Local Trash actions check pending documents in the selection or subtree. The server also blocks shared Trash while another writer may have unsaved work.

The acknowledgment covers one document generation. Cross-client durable leases, all-client snapshots or freeze coordination, and disconnected-peer acknowledgments remain open. Shared destructive operations keep their existing server-side restrictions. Idle revocation and former writer/offline recovery still require staging. An in-flight authorization check and a concurrent membership update do not share a transaction.

## Dependency remediation

The checked-in Monaco adapter validates the exact 0.55.1 sanitizer source fingerprints. It rewires the served AMD editor and the ESM module used by y-monaco to DOMPurify 3.5.1. The build refuses unexpected source or versions and preserves the sanitizer license alongside the served asset. The stock minified input remains in the npm package, outside served assets. Revisit the adapter when upgrading Monaco. The AMD smoke test initializes an editor and checks the sanitizer version.

## Academic PDF

The Bengali and mixed-language renderer shapes Unicode with Fontkit and Noto outlines, then embeds each shaped line as a PDF Type 3 glyph with a logical ToUnicode mapping. No raster text is used. Independent pypdf extraction and PDFMiner via pdfplumber search matched the fixed fixture phrases exactly. Poppler pages were rendered and inspected. Some viewers may select the line as a single unit. Browser-specific clipboard interactions remain a manual compatibility check.

## Live scope

Clerk Backend API, a uniquely scoped read-only Blob list, and a read-only Neon query with certificate-verified TLS passed. Gemini is disabled. GitHub setup lacks GITHUB_ENABLED, GITHUB_APP_SLUG, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and GITHUB_TOKEN_ENCRYPTION_KEY. GitHub and Clerk webhook secrets are also absent. No authenticated multi-user run occurred. See the [isolated staging instructions](phase-4b-integration-plan.md).


## Regression and release checks

| Check | Baseline | Release candidate |
| --- | --- | --- |
| Vitest | 125 passed | 128 passed |
| Edge | 25 passed, 10 skipped | 26 passed, 10 skipped |
| npm audit | 8 affected packages (1 high) | 6 affected packages, all moderate |
| npm audit --omit=dev | 4 affected packages (1 high) | 2 affected packages, both moderate |

Clean npm ci, TypeScript, ESLint and production build passed. The ten browser skips require isolated Clerk browser states and applicable provider setup. The added realtime loopback fixture authenticated two test tokens, merged concurrent edits and withheld the application acknowledgment until fixture persistence. The authenticated staging workflow remains pending. No comparable hosted performance speedup was measured. Persistence probes read only while a current editor has an unconfirmed local revision and are throttled per connection.

The lockfile adds explicit DOMPurify 3.5.1 and Fontkit 3.0.0 to the web workspace. Fontkit was already present transitively. No environment keys or migrations were added. Apply the existing migration set only to the intended isolated staging branch, then run npm run phase4b:preflight. Never copy credentials or browser states into the archive.
