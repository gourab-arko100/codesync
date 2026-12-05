# Collaboration and permissions

The realtime service checks Clerk session tokens and resolves project role and file membership on admission. A project role change, account disablement, file Trash action or project removal invalidates existing document access during periodic checks. The idle interval is five seconds plus database latency. New subscriptions recheck permissions. Viewer connections are read-only. Project event subscriptions recheck membership every five seconds, sharing revision queries for the same project. Document and event WebSockets have separate 100-connection caps. Document sessions enforce a 100-message-per-second limit and a 256 KiB WebSocket frame limit.

The awareness hook binds an awareness client ID to a single authenticated document connection and replaces the user ID and display name with server-trusted records. Only bounded Yjs selection coordinates pass through as presentation data. Roles are not accepted from awareness. The workspace shows active files via private project events, and cursor colors derive from awareness client IDs. Closed connections are removed from the active document list.

Ownership transfer, role changes, removal, invitation changes and leave operations enforce server-side membership. An owner must transfer ownership before leaving. A disabled account cannot receive ownership. Live multi-user testing remains credential-gated.

The authorized editor keeps an account- and file-specific IndexedDB cache for an already-open document, shows pending provider changes and uses the provider's reconnect behavior. New admission is necessary before reusing data. Detected denial, read-only transitions, logout and account switches attempt to delete relevant registered caches. Browser deletion can be delayed by another open tab. Revocation cannot remotely erase bytes already downloaded on another device. This version still requires initial authorization and does not provide cold-start offline sign-in or cross-tab cache guarantees.

Rename and move retain document IDs. Trash and replacement make old IDs inaccessible. Restore allocates new file IDs. Database state writes merge saved Yjs updates under a file row lock. Oversized persisted states are rejected. Pre-persistence memory limits, active authenticated load measurements and restart verification remain open.

## Phase 1G permission and deployment notes

Quarantine removes project access and prevents subsequent document writes. Existing document and event sockets periodically validate account and membership status. The separate user-scoped notification socket uses the same trusted origin configuration and checks current availability every five seconds. The production web build now resolves Yjs as a server external dependency. Signed-in Monaco and offline recovery verification still requires test credentials.

## Phase 2B review and debugging synchronization

Review and debugging operations commit durable PostgreSQL events. Project WebSockets send the existing refresh signal, and clients re-read the scope they are allowed to see. Live source suggestions use the original Yjs binding and model-generation checks. Debugging bookmarks are displayed only while the active source matches their recorded saved text. Replay models never attach to the collaborative provider.

## GitHub and unsaved editor content

Source Control compares server-saved content. Before applying a pull, synchronize and close editor tabs. Additive changes preserve existing document IDs. A single-writer replacement assigns a new document ID while preserving lineage, and old document frames cannot write into the replacement. Shared projects with additional editors block destructive pulls. A stale project or remote fingerprint requires review again. No GitHub webhook applies source changes.
