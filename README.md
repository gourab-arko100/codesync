<div align="center">
  <img src="apps/web/public/brand/codesync-192.png" width="88" alt="CodeSync logo" />
  <h1>CodeSync</h1>
  <p><strong>From the first line of code to the final submission.</strong></p>
  <p>A collaborative development and academic project management platform built for students, software teams, and educators.</p>
  <p>
    <img alt="Next.js" src="https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" />
    <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white" />
    <img alt="Yjs" src="https://img.shields.io/badge/Realtime-Yjs-6366F1" />
    <img alt="Deployment" src="https://img.shields.io/badge/Deployment-Hosted%20staging-64748B" />
  </p>
  <p><a href="#features">Features</a> · <a href="#architecture">Architecture</a> · <a href="#getting-started">Getting started</a> · <a href="#documentation">Documentation</a></p>
</div>

![CodeSync landing page and illustrative workspace preview](docs/images/landing-phase5b.png)

## Overview

Academic software projects involve much more than writing code. Teams need to coordinate responsibilities, communicate, review changes, document their work, and prepare submissions. These activities often end up scattered across unrelated tools.

CodeSync brings them into a single browser-based workspace, connecting collaborative development with project management and academic workflows. Students can work together on source files, track progress, prepare for a viva, and assemble submission packages, while authorized educators can manage classrooms, assignments, and evaluation.

## Features

| Area | Capabilities |
| --- | --- |
| Collaborative IDE | Monaco Editor, shared Yjs documents, nested file explorer, tabs, split views, search, editor preferences and keyboard shortcuts |
| Browser execution | JavaScript, TypeScript, Python and SQLite SQL execution, website previews, test cases, standard input and console output |
| Team communication | Project chat, direct messaging, code references, private attachments and notifications |
| Project management | Kanban, list, calendar and personal task views, project templates, favorites and archives |
| Contribution tracking | Recorded project activity and self-reported work, without equating lines of code with individual merit |
| Version history | Saved source checkpoints, recovery, snapshots and recorded code replay |
| Review and debugging | Code comments, review workflows, verified suggestions and shared diagnostics |
| AI assistance | Optional Gemini-powered coding assistance with user-reviewed context and usage limits |
| Viva preparation | AI-assisted practice questions and feedback, separate from official academic grading |
| Academic workspace | Collaborative documentation, private reports and validated submission ZIP packages |
| Faculty and classrooms | Faculty approval, enrollment, assignments, retained submissions, rubrics and manual grading |
| GitHub integration | Optional GitHub App connection, repository import, branch linking, staging, commits and controlled synchronization |
| Platform administration | Role-based access, notifications, moderation and administrative controls |

Some features require optional service configuration. See the [feature status](docs/status.md) and [outstanding requirements](docs/outstanding-requirements.md) for implementation limits.

## How it works

1. **Create a project** — Start a private workspace and organize source files and folders.
2. **Build together** — Invite teammates and edit shared documents through the realtime collaboration service.
3. **Organize the work** — Assign tasks, communicate, review changes and capture saved checkpoints.
4. **Prepare the submission** — Write documentation, generate reports, practice viva questions and assemble a submission package.
5. **Evaluate** — In a classroom workflow, authorized instructors review retained submissions and publish manual grades.

## Supported languages

| Language | Support |
| --- | --- |
| JavaScript / TypeScript | Editing and browser execution, including bounded project modules |
| Python | Editing and browser execution through Pyodide |
| SQL | Editing and isolated SQLite execution |
| HTML / CSS | Editing and website preview |
| C / C++ / Java / PHP / Rust / Go | Editing only |

Code execution is browser-based and bounded. CodeSync is not an unrestricted remote compiler or a general-purpose cloud development machine. See [execution documentation](docs/code-execution.md) and [supported languages](docs/supported-languages.md).

## Tech stack

| Layer | Technologies |
| --- | --- |
| Web application | Next.js App Router, React, TypeScript, Tailwind CSS, Lucide |
| Editor | Monaco Editor |
| Realtime collaboration | Yjs, y-monaco, Hocuspocus, WebSockets |
| Database | Neon PostgreSQL, Drizzle ORM |
| Authentication | Clerk |
| Browser runtimes | esbuild-wasm, Pyodide, SQLite WASM |
| Storage and caching | Private Vercel Blob, IndexedDB, y-indexeddb |
| AI and source control | Google Gemini, GitHub App |
| Validation and archives | Zod, JSZip |
| Hosting | Vercel (web), Render (realtime) |
| Testing | Vitest, Playwright |

## Architecture

```mermaid
flowchart TD
    B[Browser / Monaco Editor] -->|HTTPS| W[Next.js / Vercel]
    B -->|Secure WebSockets| R[Hocuspocus / Render]
    B --> I[IndexedDB cache]
    B --> E[Isolated browser execution]
    W --> C[Clerk]
    R --> C
    W --> D[(Neon PostgreSQL)]
    R --> D
    W --> S[Private Vercel Blob]
    W --> A[Gemini API - optional]
    W --> G[GitHub App - optional]
```

The web application handles the interface and application APIs. A separate persistent Node.js service handles realtime collaboration. Both services share the same authentication instance and PostgreSQL database. Supported code runs in the browser rather than on an unrestricted application server.

## Getting started

### Prerequisites

- Node.js 22.18 or later in the Node 22 release line
- npm 10 or later
- Clerk development instance
- PostgreSQL database (Neon or a compatible instance)

### Installation

```bash
git clone https://github.com/gourab-arko100/codesync.git
cd codesync
npm ci
```

Create the root environment file from the provided template:

```bash
cp .env.example .env.local
```

On Windows PowerShell, use `Copy-Item .env.example .env.local` instead. For an existing installation, preserve the configured environment file.

### Environment configuration

Configure the following core variables in `.env.local`:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
DATABASE_URL=
NEXT_PUBLIC_WS_URL=ws://localhost:1234/documents
ALLOWED_ORIGINS=http://localhost:3000
```

Optional integrations include private Blob storage, Gemini, GitHub App credentials and Clerk webhooks. Consult `.env.example` and the [environment matrix](docs/production-environment.md) for the full configuration.

Never commit `.env.local`, secret tokens or browser authentication states.

### Database setup

```bash
npm run db:migrate
```

Use a dedicated development database. For existing installations, follow the [database migration guide](docs/database.md) before upgrading.

### Start the application

Run these commands in separate terminals from the repository root:

```bash
npm run realtime
```

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Repository structure

```text
codesync/
├── apps/
│   ├── web/          # Next.js application
│   └── realtime/     # Realtime collaboration service
├── packages/         # Shared workspace packages
├── scripts/          # Build and maintenance utilities
├── docs/             # Architecture, features and operational guides
├── .env.example      # Environment template
└── package.json      # Monorepo commands
```

## Testing

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Authenticated integration tests require configured services, isolated test data and disposable accounts. See the [testing guide](docs/testing.md) for setup and browser authentication states.

## Deployment

CodeSync uses separate hosted services for the web application and realtime server.

| Service | Deployment target |
| --- | --- |
| Web application | Vercel — `apps/web` |
| Realtime service | Render — repository root |
| Database | Neon PostgreSQL |

Configure matching Clerk and database credentials, the hosted WebSocket URL, and allowed web origins. Keep optional integrations disabled until their credentials and access controls are configured.

See the [deployment guide](docs/deployment-guide.md) and [production environment matrix](docs/production-environment.md).

## Security and release status

CodeSync is deployed for hosted staging. A successful hosting build does not establish production readiness. Authenticated multi-user behavior, synchronization and recovery, private storage access, and optional integrations require verification before unrestricted public release.

Contribution signals are not proof of authorship or academic merit. AI feedback is advisory; official classroom grading is performed by authorized educators.

See [security](docs/security.md), [release blockers](docs/release-blockers.md), and [hosted integration results](docs/hosted-integration-results.md) for current limitations and verification status.

## Documentation

| Topic | Guide |
| --- | --- |
| System design | [Architecture](docs/architecture.md) |
| IDE and collaboration | [IDE](docs/ide.md) · [Collaboration](docs/collaboration.md) · [WebSockets](docs/websocket.md) |
| Project workflows | [Tasks](docs/task-management.md) · [Contributions](docs/contribution-tracking.md) · [History](docs/version-history.md) |
| AI and review | [AI assistant](docs/ai-assistant.md) · [Viva](docs/viva-preparation.md) · [Code review](docs/code-review.md) |
| Academic workflows | [Reports](docs/academic-reports.md) · [Submission packages](docs/submission-packages.md) · [Faculty system](docs/faculty-system.md) |
| GitHub | [App setup](docs/github-app-setup.md) · [Source control](docs/source-control.md) |
| Engineering and operations | [API](docs/api.md) · [Database](docs/database.md) · [Operations](docs/operations.md) |

## License

No project-wide license has been declared. Third-party dependencies and assets remain subject to their respective license terms.

---

<div align="center">
  <strong>CodeSync</strong><br />
  Build together. Ship with confidence.
</div>
