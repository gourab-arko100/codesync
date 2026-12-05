# Consolidated Phase 4A remediation plan

Use the [outstanding register](outstanding-requirements.md) as the source of acceptance evidence and status. The groups below cover every existing register ID through Phase 3. Coordinate the implementation work in Phase 4A separately from provider and staging verification.

| Priority and workstream | Register IDs | Remediation and release check |
| --- | --- | --- |
| Critical identity, access, lifecycle and moderation | A-01–02, B-01–03, D-01–02, G-01–05, ACAD-02, CLS-01, CLS-10–12, GH-01, GH-08, RUN-08 | Verify revocation, account lifecycle, authorization and sensitive retention across authenticated accounts. Resolve classroom transfer/records ownership and establish privacy-preserving operational audit policies. |
| Critical safe collaboration and persistence | E-01–03, F-01–03, REV-01–03, REPLAY-01–02, DBG-01–02, GH-05–06, RUN-03, RUN-06 | Stage simultaneous editor actions and stale sessions, prove revisions survive refresh and reconnect, and add a verified flush protocol before shared destructive operations. |
| High academic correctness and secure exports | ACAD-01, ACAD-03–09, CLS-02–09, RUN-07 | Verify denominators, privacy, artifact durability, export consistency, rubric workflows and limits with synthetic student data. Retain transparent evidence and defer broader access until audited. |
| High runtime and hosting boundaries | C-01–02, RUN-01–02, RUN-04–05, RUN-09 | Keep unsupported languages editing-only. Qualify browser resource usage and test host isolation before designing remote capacity. Book separate compute, rollout and incident response for any compiler deployment. |
| High external providers and export/sync operations | AI-01–06, GH-02–04, GH-07, GH-09–10 | Keep consent, tokens, repo boundaries and provider usage limits in place. Use staged GitHub App, Clerk, Gemini, database, Blob, and realtime fixtures. Avoid guessing provider behavior or granting broad permissions to unblock optional workflows. |

Public rollout depends on proving cross-account isolation, revocation, academic record durability, credential protection, restore recovery and execution resource limits. A hostile multi-tenant compiler service, shared destructive pulls without a flush handshake, and universal unbounded project export are incompatible with the existing hosting assumptions. Leave those paths disabled or bounded until suitable infrastructure is verified.

## Phase 4A disposition

The detailed audit records the implementation, tests, security scope and remaining work for every item. Priority 0 work in this archive includes account-bound editor startup, device-local cleanup and revocable report grants. Remaining high-priority gaps include collaborative flush and offline restart recovery, staging revocation and storage lifecycle, classroom records handoff and optional runtime infrastructure. See [completion audit](phase-4a-completion-audit.md) and [release blockers](release-blockers.md).
