# CodeSync

<img src="apps/web/public/brand/codesync-192.png" width="64" height="64" alt="">

From the first line of code to the final submission.

CodeSync gives academic software teams a private workspace for source files, project tasks and conversations. This archive contains the Phase 4A source and the earlier Phase 1 milestones. See the [feature checklist](docs/status.md) for the remaining scope.

![Local production landing page and illustrative workspace preview](docs/images/landing-phase5b.png)

## Workflows

- Sign in with Clerk and create a private project with a starter README.
- Create, rename, upload, download, duplicate and recover text files. Use nested paths such as `src/main.ts`.
- Invite a teammate as an editor or viewer. Invitations expire in 24 hours and can be used once.
- Open the same file in Monaco. The collaboration service validates access, synchronizes Yjs documents and stores merged updates in PostgreSQL.
- Plan work with the Kanban, List, Calendar and My Tasks views. Link code ranges and share task references in project chat.
- Review project contributions and self-reported work, or capture and restore a saved source checkpoint.
- Use the nested explorer to manage folders, import archives, and export whole projects or a single folder. An optional private Blob store enables binary assets.

- Run supported source from the workspace with Alt+Enter and open Website preview for project HTML and CSS. See [browser execution](docs/code-execution.md) for isolation, supported APIs and limits.

## Run locally

Use Node.js 22.18 or later in the Node 22 line and npm 10 or later. Create a Clerk development instance and a PostgreSQL database. Use the same Clerk instance and database for both services. Enable email, Google and GitHub methods in Clerk if your deployment needs all three.

```powershell
npm ci
Copy-Item .env.example .env.local
```

Fill in `DATABASE_URL`, `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` once in the root `.env.local`. The default web origin is `http://localhost:3000` and the default realtime URL is `ws://localhost:1234/documents`. If you change either port, update `ALLOWED_ORIGINS` or `NEXT_PUBLIC_WS_URL` to match. Set `CLERK_WEBHOOK_SIGNING_SECRET` if you register the account deletion webhook.

For an upgrade, move your local settings into the root file and remove the former per-app environment files. The root file is Git-ignored. Values exported by your shell or service host take precedence. Set only browser-safe values in `NEXT_PUBLIC_*` variables. See [deployment](docs/deployment.md) for the separate hosted services.

```powershell
npm run db:migrate
```

For an existing installation, apply migrations through 0028 before updating either service. Update both services together. Phase 1F documentation covers [tasks](docs/task-management.md), [contributions](docs/contribution-tracking.md) and [version history](docs/version-history.md).

Start the following in two separate terminals at the repo root.

```powershell
npm run realtime
```

```powershell
npm run dev
```

Open [localhost:3000](http://localhost:3000). The landing pages run without credentials. The authenticated workspace requires both Clerk and PostgreSQL, and shared editing also requires the collaboration service.

See [file management](docs/file-management.md), [private storage](docs/storage.md), [collaboration](docs/collaboration.md), and [testing](docs/testing.md) for Phase 1B workflows.

Open Messages from the dashboard or open Project chat in the workspace. See [messaging](docs/messaging.md) for delivery, privacy, and private attachment configuration.

Use the project dashboard and overview to manage metadata, favorites, archives, and templates. The workspace provides bounded tabs, same-model splits, quick open, saved project search and editor settings. See [IDE](docs/ide.md), [project management](docs/project-management.md) and [keyboard shortcuts](docs/keyboard-shortcuts.md).

## Architecture

```mermaid
flowchart LR
    B[Browser and Monaco] -->|HTTPS and server actions| W[Next.js on Vercel]
    B -->|WSS documents and events| R[Node and Hocuspocus on Render]
    W --> C[Clerk]
    R --> C
    W --> D[(Neon PostgreSQL)]
    R --> D
    B --> I[(IndexedDB cache)]
```

Next.js App Router, strict TypeScript, React, Tailwind CSS, Lucide, Zod, Drizzle, PostgreSQL, Clerk, Monaco, Yjs, y-monaco, Hocuspocus, WebSockets, y-indexeddb and JSZip.

## Checks

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts the built web app on port 3100. Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Microsoft Edge. For the two-account test, point `OWNER_STORAGE_STATE` and `EDITOR_STORAGE_STATE` at separate Clerk-authenticated Playwright storage states created against the test origin. Set Clerk and the collaboration service to allow that origin. Use an isolated test database because the test creates a project.

## Deploy

See [deployment](docs/deployment.md) for Vercel and Render setup, [database](docs/database.md) for schema and migrations, [API](docs/api.md) and [WebSockets](docs/websocket.md) for protocol behavior, and [security](docs/security.md) for the authorization model and release gaps. See [architecture](docs/architecture.md) and the [feature checklist](docs/status.md) before planning the next implementation pass.

## Roadmap

Finish authenticated integration verification, account and membership lifecycle, file recovery and snapshots, messaging integration, notifications and administrative controls before treating the application as a production release. Academic submission packages, faculty tools and review features follow the core release.

## Notifications and platform operations

Use the notification bell for committed project, task and messaging activity. Operators configure CODESYNC_SUPER_ADMIN_IDS in the web environment and open /admin. See [notifications](docs/notifications.md), [administration](docs/administration.md), [operations](docs/operations.md), and the [outstanding requirements register](docs/outstanding-requirements.md).

## AI coding and viva practice

Use AI assistant in the workspace or open the full assistant and Viva preparation from the dashboard. Review all outgoing context before sending it to Gemini. Apply migrations 0009 and 0010. Enable the optional Gemini integration only after setting GEMINI_API_KEY and GEMINI_MODEL in the web environment. See [Gemini integration](docs/gemini-integration.md), [AI assistant](docs/ai-assistant.md), [Viva preparation](docs/viva-preparation.md), and [AI security](docs/ai-security.md).

## Collaborative review, replay and debugging

Open Reviews, Code replay or Debugging from a project overview. Use the workspace for Monaco comments, verified suggestion application and explicitly shared diagnostics. Apply migrations 0011 through 0015 and run both services. See [code review](docs/code-review.md), [replay](docs/code-replay.md), and [debugging](docs/collaborative-debugging.md).

## Academic reports and submissions

Open **Academic workspace** on a project to manage optional academic profiles, generate private reports, author collaborative Markdown, and validate and download a submission ZIP. See [academic reports](docs/academic-reports.md), [project documentation](docs/project-documentation.md), [submission packages](docs/submission-packages.md) and the [Phase 2 audit](docs/outstanding-requirements.md). Apply migration `0016_academic_exports.sql` with the normal migration command. Academic exports require no new environment variables.

## Classrooms and academic evaluation

Open **Classrooms** from the projects dashboard. Request faculty access, then have a CodeSync administrator approve the request from **Administration → Faculty approval**. Open **Classrooms → Create classroom** and generate an enrollment code. Students request enrollment from their own accounts. Instructors approve enrollment, publish assignments, and evaluate retained attempts from the submission queue. See [faculty system](docs/faculty-system.md), [classroom submissions](docs/academic-submissions.md), and [rubrics and grading](docs/rubrics-and-grading.md).

Run `npm run db:migrate` with the configured PostgreSQL database to apply migrations through 0022. Phase 3A uses the existing Clerk, PostgreSQL and optional project Blob configuration. Run the existing reminders maintenance command to deliver scheduled in-app academic notifications.

## GitHub in Phase 3B

Apply migrations through 0024, then configure the optional GitHub App in the web service. Sign in with Clerk and open **Settings → GitHub integration**. Connect GitHub and install the App on selected repositories. To import, review the source revision and accept creation of a private CodeSync project. For an existing project, open **Source Control**, link a branch, review and stage saved files, prepare a commit, and separately confirm push. See [GitHub App setup](docs/github-app-setup.md), [source control](docs/source-control.md) and [synchronization limits](docs/github-synchronization.md).

## Phase 3C execution

Open a JavaScript, TypeScript, Python or SQL file and use **Run current file**. The console supports bounded project modules, named browser-local presets, private test cases, output download, and SQLite query results. HTML and CSS use **Website preview**. C, C++, Java, PHP, Rust and Go remain editing-only. See [supported languages](docs/supported-languages.md), [advanced execution](docs/advanced-execution.md) and [Phase 4A remediation](docs/phase-4a-remediation.md).

## Phase 4A remediation

Apply migrations 0025 and 0026 with `npm run db:migrate`. The release adds an account-bound workspace, pause-aware viva timing, bounded usage retention, admin GitHub pause, seven-day report grants, classroom extension notifications and per-test deadlines. See the [completion audit](docs/phase-4a-completion-audit.md), [Phase 4B integration plan](docs/phase-4b-integration-plan.md) and [release blockers](docs/release-blockers.md).

For live integration checks, use the isolated staging workflow in the [Phase 4B integration plan](docs/phase-4b-integration-plan.md). Run `npm run phase4b:preflight` to check which settings are missing without printing values.


See [production readiness](docs/production-readiness.md) for the current public release gate and [Phase 5B deployment preparation](docs/phase-5b-deployment-plan.md) for the hosted setup and rollback checklist.

## Hosted staging

Follow the [deployment guide](docs/deployment-guide.md) and [environment matrix](docs/production-environment.md) for Vercel web, Render realtime, and isolated Neon staging. See the [hosted verification report](docs/hosted-integration-results.md) for completed checks and remaining gates.

The archive has no project-wide LICENSE file. Dependency and asset terms remain with their respective providers and packages. The build copies the patched DOMPurify license next to its generated browser asset.
