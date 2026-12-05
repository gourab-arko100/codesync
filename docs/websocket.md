# WebSocket protocols

- `/documents` uses the Hocuspocus protocol. The document name is `projectUUID:fileUUID`. Authentication uses a Clerk session token. Viewers receive a read-only connection. The service rechecks permissions on incoming document traffic and every five seconds, and requests renewed Clerk tokens before expiration.
- `/events` accepts a single initial JSON message with `project` and `token`. The server sends the string `refresh` when stored project activity or message IDs change. The web client refetches authorized data. Writes use authenticated server actions. Project event queries poll PostgreSQL every five seconds per connected client.
- Both endpoints require a browser origin listed in `ALLOWED_ORIGINS`. Use WSS in hosted environments.

## Yjs persistence

The service loads the existing Yjs update on initial document load. Debounced stores encode current state and merge it with any stored update while holding the file row lock. An editor's account-scoped IndexedDB cache opens only after successful remote admission in that browser view and then supports edits during a temporary connection interruption. Cold offline startup and offline permission assurance remain open.

Document authorization now compares the complete project role and excludes deleted files. A restored file has a new document key and cannot receive queued updates addressed to its original key. Cursor names are displayed as unverified.

Document client IDs are bound to their authenticated connection before presence is broadcast. The server supplies verified user and file identity; selection coordinates are only presentation. The project events stream emits bounded active file presence, polls membership every five seconds and shares revision queries within each project. See testing.md for the loopback smoke results.

Phase 1D implements auth, subscribe, unsubscribe, sync, send and typing on /messaging. Events include authenticated, subscribed, changed, history, ack, signals, revoked and error. Acks reflect database commits. Scope authorization is checked before serving rows. See messaging.md.
