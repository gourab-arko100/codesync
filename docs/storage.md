# Private binary storage

Create a private Vercel Blob store and set BLOB_READ_WRITE_TOKEN in the root `.env.local` and on the Vercel web deployment. The realtime service does not need the token. Store uploads go under codesync/{projectId}/{uuid}. Client responses contain the project path and app download endpoints only. Install dependencies with npm ci.

The app accepts PNG, JPEG, WebP, GIF and PDF. It checks signatures against a strict filename extension allowlist. Each binary upload or compressed archive is capped at 3 MiB. Project binary storage defaults to 25 MiB, including assets referenced by Trash. CODESYNC_BINARY_MAX_BYTES can lower the per-file upload limit. CODESYNC_PROJECT_STORAGE_BYTES can change the project quota up to 256 MiB. Images use an authorized same-origin app endpoint with private cache headers and nosniff. PDFs are attachment-only. Executable files, SVG, Office documents and browser preview images are unsupported. Format signatures are not antivirus scanning or complete file validation.

Text workflows remain available without the Blob token. Archive inspection identifies binary entries and offers text-only import. Upload and import cancellation terminate the browser request, while the remote operation may already have progressed. The server attempts rollback cleanup, and duplicate files can share the same immutable Blob reference. Removing one copy leaves other references intact.

Run the following from the repository root to inspect a bounded page of older orphan objects. The command is a dry run by default. Use BLOB_CLEANUP_CURSOR to continue paging. Review candidates on an isolated store before explicitly passing --apply.

    node --experimental-transform-types scripts/reconcile-blobs.ts

Live private-store integration was blocked by missing credentials.

## Phase 1G storage operations

Run npm run platform:maintenance -- storage to inspect bounded orphan and staged-upload candidates. The explicit --apply flag moves eligible metadata to a provider-deletion retry queue in a transaction. Files in Trash, retained snapshots, attached messages and task attachments protect their objects. Provider deletion checks committed metadata again before acting. Retry operations are backlogged and rate-bounded. Full provider inventory comparison and remote missing-object reconciliation remain pending.
