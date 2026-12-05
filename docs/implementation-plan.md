# Implementation plan

1. Split the Vercel web app and persistent Render collaboration service into npm workspaces. Share Zod input contracts and relational schema.
2. Store Clerk identities, projects, memberships, files, tasks and messages in PostgreSQL. Scope queries to the membership, validate mutation inputs and use fixed roles.
3. Use Clerk sessions for HTTP and Hocuspocus authentication, with an explicit WebSocket origin allowlist. Address documents by immutable project and file UUIDs and persist Yjs update state.
4. Build a neutral, compact interface with indigo accents, accessible controls and a desktop-oriented workspace.
5. Build and verify the authenticated project → file → editor workflow before extending tasks, communication and deployment. Track gaps in the feature checklist.
