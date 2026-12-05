# Phase 1G security review

The review followed authenticated HTTP actions, project and conversation permission checks, private download routes, realtime handshakes, archived and suspended account checks, ZIP validation, browser execution isolation, snapshots, and operational tools. Local tests use incremental migrations, PGlite, a loopback WebSocket and injected fixture identities. They do not replace a live security assessment.

| Severity | Component | Finding and remediation |
| --- | --- | --- |
| High | Private project access | Central membership now excludes quarantined projects. Invitation consumption and document sync/store also reject quarantined projects. Validate revocation through a real two-account session before release. |
| High | Administrative privilege and report privacy | Separate platform roles, trusted bootstrap IDs, role hierarchy checks, database write guards, and an audited evidence action restrict administrative and moderation scope. The queue excludes reporter identity and stored evidence. |
| High | Blob maintenance | Database references are checked before retiring metadata and again before provider deletion. Private SDK operations, inventory comparison and provider failure behavior require live integration. |
| High | Account lifecycle | The self-service action requires recent Clerk verification and a project ownership check, and blocks active access before provider deletion. The Clerk/webhook failure and recovery paths require a disposable live account. |
| Medium | Web security headers | Responses set MIME protection, restricted frame embedding, referrer controls, disabled capture-related permissions, and production HSTS. CSP limits base URLs, object embedding and ancestors. A complete Clerk-compatible script and connect policy is pending. Isolation within executable frames remains governed by their own sandbox and CSP. |
| Medium | Rate and load management | Admin operations, reporting, existing chat and resource quotas, connection caps, and job limits constrain covered operations. Aggregate upload/import/snapshot request rates and distributed global connection capacity are not yet measured or enforced through one shared limiter. |
| Medium | Authenticated collaboration | Membership and token expiry are periodically revalidated. Live permission changes, authenticated offline reconnect, role revocation and cross-browser cache cleanup remain unverified. |
| Medium | Storage operations | The retry queue reconciles application-known records. Remote inventory enumeration and reconciliation of missing live objects remain pending. |
| Medium | Evidence and audit lifecycle | Short report evidence is access-audited and retention is bounded. Audit logs remain append-oriented at the application layer. External immutable audit export and security-event outcome aggregation are pending. |

## Duplicate Yjs import warning

npm ls yjs --all showed one resolved version, 13.6.33, shared by Hocuspocus, y-protocols, y-monaco and y-indexeddb. The warning appeared under the previous production build despite that one installed version. The production server now externalizes Yjs through Next.js serverExternalPackages, avoiding redundant bundled server instances. It does not change the client Yjs graph or force dependency overrides. The production build no longer emits the warning. Local document isolation, multiple document transport, snapshot and restore tests passed. Verify signed-in Monaco split views, snapshot restoration and offline reconnect against the migrated services.

No unrestricted administrator source browsing or message browsing was added. No destructive maintenance was applied to a live provider or database during verification.
