# Phase 1D messaging

## Storage and migration

Apply migration 0003_messaging before updating the web and realtime services. It creates one conversation per existing project, automatically creates one for new projects, and attaches legacy messages without replacing them. Their sequence is backfilled chronologically using creation time and ID. Direct conversations use a unique canonical pair of users and a stored request state. Project messages retain their project foreign key. Direct messages have no project linkage and do not enter project contributions.

The messages table has an indexed conversation sequence and a unique conversation/author/nonce key. Separate rows store per-user read cursors and settings, reactions, reports, blocks, and attachment metadata. Pinned, edited and deleted state live on the message. Deletion clears user text and snippets. Attachment bytes remain private until the retention reconciler removes them. Existing person names and avatars come from Clerk-backed user records. Users can choose a unique, lower-case username and manage request and presence preferences in Messages settings.

## Permissions

Owners, editors and viewers can send, reply, react, search, mark read, upload and download in their project groups. Owners and editors may pin. Only the sender can edit or delete a message. Reports create a restricted record with no general-purpose moderation interface.

Direct requests require an active unblocked recipient who accepts requests. Only recipients accept or decline; only the requester cancels. Only accepted pairs can exchange messages. A block in either direction hides the direct conversation from both lists and rejects its messages, history, downloads and future requests. Unblocking an accepted conversation restores access. Blocking a pending pair cancels its request.

The shared service checks fresh authorization for each history read, send, mutation and download. Per-conversation locks serialize sends and rate limits. Group operations hold a project share lock relative to membership changes; direct operations synchronize with pair blocking using stable user-row lock ordering. References must point to an active file in the current project. The workspace independently checks file membership on navigation.

## Realtime transport

The existing Render-compatible Node process adds /messaging alongside /documents and /events. It authenticates an origin-checked Clerk session token with an auth frame, supports token renewal, and binds one selected conversation to each connection. subscribe and unsubscribe manage scope; sync returns an authorized page, send persists before ack, and typing publishes ephemeral scoped activity. An ack includes the persisted message ID, client nonce and sequence. Invalid frames close the socket. Recent history can also be read through authenticated HTTP.

A shared poll checks conversation revisions approximately every 1.5 seconds when subscribers exist. A second batched query revalidates subscriptions roughly every five to six seconds plus database latency. Revisions carry no message body; clients request authorized history after a change. Read receipts advance monotonically. Typing expires after 3.5 seconds and uses no database writes. Presence is scoped to open subscriptions and follows visibility preferences after token refresh. An unavailable realtime service falls back to HTTP for sending and history.

The UI renders an optimistic item and retries failures with the same nonce. Commit-before-ack and unique keys make retries safe across tabs and reconnects. The client reloads the recent page on reconnect. If it detects a gap, older pages remain available by sequence. Changes to older cached history may require reopening it. The client retains up to 200 messages and paginates 30 at a time.

The server supports one realtime instance for ephemeral signals. Revision polling can observe shared PostgreSQL commits across processes, but inter-instance typing and online presence are not implemented. No horizontal-capacity claim is made. Limits include 100 sockets, one conversation each, 16 frames per second and 48 KiB per frame. Default send limit is 20 per minute per user and conversation. The inbox returns up to 150 conversations and refreshes the list every 15 seconds when visible. Neon and Render capacity remains unmeasured.

## Developer messaging

The shared inbox and workspace panel render inert snippets with lightweight syntax highlighting, copying, explicit Monaco selection/file sharing and explicit execution output sharing. Opening a file reference routes to the authenticated workspace, with the starting line if supplied. Mentions highlight usernames in the participant list. Bold, inline code and raw text are rendered with React nodes. Raw HTML does not execute. Mention notifications and advanced Markdown are deferred.

## Private attachments

Use the same private Vercel Blob store as project files. Configure BLOB_READ_WRITE_TOKEN on the web application only. The messaging prefix is codesync-chat/. Users select or drop one file at a time and can cancel the upload request, remove staged files, or attach up to four items per message. Supported formats include PNG, JPEG, GIF, WebP, PDF, UTF-8 text and source formats, and bounded ZIP archives. Office-specific document formats are not supported. ZIPs reuse the project archive validator. Inline previews are restricted to checked raster images. Other formats download as attachments with private no-store and nosniff headers.

The app authorizes upload staging and each download. Only the uploader can use a staged attachment. A message cannot adopt an attachment from another conversation. Each upload is capped at 3 MiB; conversation storage defaults to 25 MiB. Binary upload cancellation is best effort. Unsent objects older than 24 hours and attachments on messages deleted more than seven days can be reconciled in batches. The command defaults to dry run:

    node --experimental-transform-types scripts/reconcile-blobs.ts --messaging

Supply --apply only after reviewing the dry-run counts. The reconciler also finds aged unrecorded objects. The project-files cleanup path remains available without --messaging. A missing Blob token affects attachment uploads and reads only.

## Local setup and verification

Run npm ci and configure existing Clerk, database and WebSocket variables. Run npm run db:migrate, then npm run realtime and npm run dev in separate terminals. Navigate to /messages or open Project chat from a workspace. No new service is required. Optional web limits are CODESYNC_CHAT_ATTACHMENT_BYTES and CODESYNC_CHAT_STORAGE_BYTES. CODESYNC_CHAT_MESSAGES_PER_MINUTE should match between web and realtime.

The PGlite fixture exercises preservation, ordering, permissions, ownership, blocking, request decisions, acknowledgements, local WebSocket delivery, reconnect, rate limits and attachment ownership. Its Clerk verifier uses fixture tokens in test code only. For live verification see testing.md. No end-to-end encryption or production-scale deployment verification is claimed.
