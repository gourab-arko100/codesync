# Public release blockers

Phase 4B staging is ready to begin once the operator provisions disposable credentials and isolated services. Public release remains blocked.

| Priority | Blocker | Acceptance evidence |
| --- | --- | --- |
| Critical | Identity, revocation and retained-record safety | Authenticated cross-account/browser checks, Clerk revocation and deletion retry, classroom archival and verified restoration using synthetic records. |
| Critical | Collaborative destructive transitions | Prove an all-client flush and revision barrier before enabling shared destructive operations. Establish an offline re-entry and recoverable export policy. |
| Critical | Private storage and migration | Apply incremental migrations to a copied dataset. Perform private Blob lifecycle, reference retention, authoritative missing-object reconciliation and recovery tests. |
| Critical if enabled | Hostile multi-user remote compilation | Keep remote execution unavailable while no separate production-grade sandbox has passed resource, network, filesystem and identity tests. |
| High | GitHub and AI provider operation | Validate live consent, provider permissions, credential refresh/revocation, protected branches, signed webhook handling, redaction and quotas with disposable repositories and source. |
| High | Capacity and operations | Establish deployment-specific database, realtime, bandwidth and memory limits. Verify restoration, bounded cleanup and monitoring with synthetic operational data. |

The [completion audit](phase-4a-completion-audit.md) separates these release blockers from feature gaps and provider-dependent verification. CodeSync's available browser runtimes remain JavaScript, TypeScript, Pyodide Python and SQLite, with HTML/CSS preview.
The continuation verifies saved export bytes against the requesting session’s captured drafts. Public collaborative export and restore still require a cross-client flush protocol and hosted offline/revocation acceptance.


Phase 4B verified the Clerk Backend API, a read-only Neon schema and TLS connection, and provider-level private Blob upload, read, denial and cleanup. The remaining release gates include signed-in Clerk lifecycle and revocation, application-level Blob access and retained artifacts, isolated backup/recovery and capacity, and live Gemini, GitHub and hosted realtime. Authenticated write and two-user recovery tests are pending isolated staging. See [integration results](phase-4b-integration-results.md).


Phase 5A blocks destructive snapshot and ZIP replacement while another project writer has access. Pending offline changes, cross-client persisted acknowledgments and recovery still require a complete protocol and authenticated acceptance. Hosted cross-account acceptance and staged rollback, capacity and retention testing remain open. See [production readiness](production-readiness.md).

The release candidate remediates the Monaco sanitizer and Bengali PDF mapping. All-client coordination and isolated authenticated recovery remain public release blockers. See [release candidate](release-candidate.md).

Phase 5B adds restricted staging authorization and exact realtime origin configuration. These controls do not change the public release status. Complete hosted cross-account acceptance, all-client synchronization coordination, isolated offline recovery, artifact privacy and rollback verification.
