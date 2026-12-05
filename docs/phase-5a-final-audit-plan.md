# Phase 5A final audit plan

## Security and live acceptance

- Complete the isolated Clerk lifecycle, cross-account access, role changes, expired sessions, private Blob retention, and signed webhook tests. Include old sockets and document generations after access changes and offline reconnect.
- Keep shared destructive operations restricted until cross-client saving and recovery are proven. Rehearse backup and recovery with retained artifact fingerprints.
- Test GitHub permission and token changes in a disposable repo. Verify Gemini redaction, cancellation, structured responses and quotas with synthetic prompts.
- Recheck Bengali logical PDF extraction with independent readers before closing ACAD-04.

## Performance

- Measure database pool saturation and authorization query cost under simultaneous editing. Validate realtime memory, reconnect behavior, Blob counters, and report/ZIP memory using isolated synthetic data.
- Measure runtime initialization and cancellation on a slower device and a second browser. Establish provider and application limits before setting public capacity targets.

## Accessibility and interface consistency

- Review keyboard navigation, focus management, accessible status updates, contrast and reduced motion across Monaco, split panes, explorer, task board, modal dialogs and runtime panels.
- Review narrow viewports for chat, gradebook, source control and workspace output. Check overflow, target sizes, tab order, and consistent error and retry messages.

## Release gate

Require the full regression suite, credentialed isolated acceptance, a rollback rehearsal and closure of critical [release blockers](release-blockers.md). Deployment remains in Phase 5B.
