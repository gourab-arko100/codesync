import {Bot,ChartNoAxesCombined,ClipboardCheck,CodeXml,FileText,GitBranch,GitPullRequest,GraduationCap,History,Layers,MessagesSquare,NotebookPen,ShieldCheck,Terminal} from 'lucide-react';

export const features = [
  {
    icon:CodeXml, title:'Collaborative development',
    description:'Open a private project in the browser and work in a shared Monaco editor. Authorized teammates can edit the same file and see each other’s cursors without passing copies back and forth.',
    capabilities:['Nested files and folders, syntax highlighting, tabs and a split editor','Project search, diagnostics, commands and keyboard shortcuts','Execution console, website preview, presence and saved snapshots'],
    example:'Work on different parts of an API handler in one shared file, then use the console to check the result.',
    limit:'Connected editors wait for an individual save acknowledgment. Local draft recovery varies with browser storage and access. A save acknowledgment does not prove that every collaborator has saved.',
  },
  {
    icon:Terminal, title:'Browser-based code execution',
    description:'Run JavaScript, TypeScript, Python and SQLite SQL in the browser. Open HTML and CSS in a separate Website preview.',
    capabilities:['Select relative JavaScript, TypeScript or Python source files','Provide standard input for supported runners and inspect output or errors','Use test cases where supported, stop a run, and inspect SQLite result tables'],
    example:'Run a Python parser against a few sample input lines before asking someone to review it.',
    limit:'TypeScript is transpiled without full type checking, SQLite state resets each run, and preview uses a limited browser API. There is no unrestricted server-side execution.',
  },
  {
    icon:MessagesSquare, title:'Team communication',
    description:'Keep project discussions next to the work they describe. Use direct messages for separate conversations and message requests when consent is needed.',
    capabilities:['Project chat, direct messages, requests, replies, reactions and pins','Attachments, code snippets, and supported file and task references','Unread indicators and notifications for supported events'],
    example:'Reply to a project message with the code snippet and task reference that explain a fix.',
  },
  {
    icon:Layers, title:'Project and task management',
    description:'Turn a project brief into tasks the team can assign and follow through a Kanban board.',
    capabilities:['Assignees, priorities, deadlines and labels','Checklists, subtasks, dependencies and discussions','Board, list, calendar and assigned task views'],
    example:'Assign the frontend, backend, database and documentation work to four teammates. Link the backend task to the database schema it needs.',
  },
  {
    icon:ChartNoAxesCombined, title:'Contributions and activity',
    description:'Review what the workspace recorded alongside what team members report themselves.',
    capabilities:['Project events, activity timelines and task completion','Approximate editing signals and self-reported contributions','Individual and team contribution reports with date filters'],
    example:'Use a report to recall who reviewed a change or finished a milestone before discussing individual responsibilities.',
    limit:'These records help explain activity. They do not establish authorship, productivity or academic merit, and they are not automatic grades.',
  },
  {
    icon:GitPullRequest, title:'Code review and debugging',
    description:'Request feedback on a saved revision and keep the review history tied to that revision. Share selected evidence in a debugging session.',
    capabilities:['Assigned reviewers, inline discussion and proposed changes','Selected diagnostics, source excerpts and execution output','Historical checkpoints, playback and comparison of two retained checkpoints for one file'],
    example:'Attach an error and its source line to a debugging session, then ask a teammate to review the proposed fix.',
    limit:'Replay shows recorded checkpoints rather than exact keystrokes. Debugging does not provide interactive breakpoints or call-stack stepping.',
  },
  {
    icon:Bot, title:'AI coding assistant',
    description:'Ask for an explanation, debugging help, a proposed change or a documentation draft. Choose the context and review the preview before sending it.',
    capabilities:['Selected code, diagnostics or project files as context','Suggested changes can be compared with the current editor contents','Applicable suggestions require explicit confirmation before changing code'],
    example:'Send a small failing function and its error message for an explanation before deciding on a fix.',
    limit:'The assistant depends on Gemini configuration, availability and quotas. Review generated code, explanations and documentation before using them.',
  },
  {
    icon:NotebookPen, title:'Viva preparation',
    description:'Practice explaining your project with questions based on the material you choose to share.',
    capabilities:['Project-based question sets and personalized practice','Text answers and mock viva sessions','Feedback for topic revision and technical concept explanations'],
    example:'Practice explaining a schema decision, then revisit indexing or data modeling topics raised by the feedback.',
    limit:'AI feedback is for practice and never becomes an official academic grade.',
  },
  {
    icon:GitBranch, title:'GitHub integration',
    description:'Connect a configured GitHub App to browse accessible repositories and bring repository files into a project.',
    capabilities:['Repository import, linked branches and commit history','Staging, commit creation, permitted non-force pushes and pull previews','Conflict choices, pull request information and issue references'],
    example:'Preview a pull and inspect the files that conflict with saved local changes before applying any resolution.',
    limit:'Requires the GitHub App and repository permission. It covers selected Git workflows, and live provider acceptance remains pending. Shared destructive changes may be blocked.',
  },
  {
    icon:History, title:'Project history and snapshots',
    description:'Capture a checkpoint of saved project files and inspect earlier versions as work evolves.',
    capabilities:['Named checkpoints, saved revisions and supported comparisons','Download historical source or recover an individual file to a new path','Owner-controlled project restoration and recovery checkpoints'],
    example:'Recover a configuration file from last week under a new filename and compare it with today’s version.',
    limit:'Shared replacement and restoration can be blocked while another writer may have unsaved changes. Snapshots contain saved data.',
  },
  {
    icon:FileText, title:'Academic reports and documentation',
    description:'Document a project and turn recorded evidence into dated progress or contribution reports.',
    capabilities:['Individual and team reporting, technical documentation and Markdown templates','PDF, CSV and JSON exports, plus report history','Configurable report sections and optional AI-assisted drafting'],
    example:'Keep an architecture note in the project and create a team report covering the weeks before a review.',
    limit:'English, Bengali and mixed-language PDF extraction passed independent checks. Some readers may select a shaped Bengali line as one unit.',
  },
  {
    icon:ClipboardCheck, title:'Academic submission preparation',
    description:'Package selected saved files, supporting documentation and approved reports into a submission ZIP.',
    capabilities:['Validation before download, file manifests and SHA-256 fingerprints','Source and documentation selection with sensitive paths excluded','Separate official classroom attempts retain the submitted revision and history'],
    example:'Validate a project ZIP for an external hand-in, or submit a saved revision under a published classroom assignment.',
    limit:'Downloading a package does not submit an assignment. Official CodeSync submissions follow the classroom deadline and attempt rules.',
  },
  {
    icon:GraduationCap, title:'Faculty and classroom management',
    description:'Approved faculty can enroll students, delegate selected tasks to teaching assistants and publish assignments.',
    capabilities:['Individual and team assignments, deadlines, attempts and announcements','Inspect immutable submitted source and record rubric-based manual feedback','Finalize and publish grades, review history and export the gradebook'],
    example:'Publish a team assignment and review each submitted version against a rubric before releasing grades.',
    limit:'Teaching assistants only have assigned permissions. A classroom does not automatically connect to a university learning management system.',
  },
  {
    icon:ShieldCheck, title:'Privacy and administration',
    description:'Sign in to access private projects and artifacts according to your role. Deployment operators can restrict staging access and configure service limits.',
    capabilities:['Project roles, private file access and explicit sharing','Abuse reports, account restrictions and scoped administrator actions','Audit records and usage or storage controls'],
    example:'Give a reviewer viewing access without letting them change files, and revoke that access when the review is over.',
  },
] as const;

export const workflow = [
  ['Create your account','Sign up or sign in, then open the dashboard to see the projects and tools available to your account.'],
  ['Create a project','Choose New project and a starter template. When GitHub is configured, you can also import an accessible repository.'],
  ['Invite your teammates','Use Members to generate an editor or viewer invitation. Send the one-use link to the intended teammate.'],
  ['Build together','Open a shared file, edit in the browser, run supported code, and discuss changes in project chat.'],
  ['Organize your work','Assign tasks, set dates and priorities, check dependencies, and record progress and contributions.'],
  ['Review and improve','Request a review, share selected debugging evidence, capture a snapshot, or ask the configured AI assistant for help.'],
  ['Prepare documentation','Write technical notes and generate project or contribution reports from the selected period.'],
  ['Prepare or submit your project','Validate and download a submission ZIP, or submit the saved revision through the published classroom assignment.'],
  ['Prepare for your viva','Generate practice questions from selected project context, answer in text and review practice feedback.'],
] as const;

export const audiences = [
  ['Students','For a group assignment, split the code and documentation tasks, prepare an export, and practice explaining your design for a viva.'],
  ['Developers','Open a project in the browser, run a focused example, request a review and use a configured GitHub App to synchronize a permitted branch.'],
  ['Project teams','Use one board for responsibilities, due dates and dependencies, and keep decisions and recorded contributions tied to the project.'],
  ['Faculty members','Publish an individual or team assignment, inspect the submitted revision, assess it against a rubric and publish feedback when ready.'],
] as const;

export const documentation = [
  {id:'getting-started',title:'Getting started',steps:['Use Sign in or create an account through the authentication screen. Hosted staging may require an invitation from the operator.','Choose Open workspace to reach the dashboard. Select New project, enter a name and choose a starter template.','Use the dashboard filters to find recent, favorite or archived projects. Open a project to see its workspace and project tools.']},
  {id:'using-the-ide',title:'Using the IDE',steps:['In Files, enter a path such as src/main.ts and use Create file. Use the explorer actions to organize folders, rename files or move eligible source to Trash.','Select files to open tabs. Use the tab controls and split options to view two files while keeping the project tree available.','Use Run current file or Alt+Enter on supported source. Read output in the Execution console. Use Website preview for HTML and CSS.']},
  {id:'collaborating',title:'Collaborating with teammates',steps:['As owner, open Members, choose Editor or Viewer and use Create invitation. The recipient signs in and uses the invitation link.','Owners manage membership and permissions. Editors can change project source. Viewers can read project files and participate in supported discussions.','Open the same file and coordinate in Chat. If you disconnect, keep the tab open and check its pending status after reconnecting. Use Download draft when available if saving cannot finish.']},
  {id:'managing-projects',title:'Managing projects',steps:['Open the project’s Tasks view or the workspace Tasks panel and add a task. Open the task detail to assign people, set a deadline or record dependencies.','Use the board to move tasks through their statuses; use filters or another task view to check what is due.','Open Contributions to inspect recorded activity and approximate editing signals, or to add a self-reported contribution.']},
  {id:'using-ai',title:'Using AI features',steps:['Open AI assistant from the dashboard or workspace. With the integration enabled, write a focused request and choose what to include under Context to include.','Review the text and selections before sending the request. For an applicable edit, compare the proposed change and use Confirm and apply only if it is correct.','Open Viva practice from the dashboard to choose project context, generate a practice set and review feedback. Provider and operator limits apply.']},
  {id:'using-github',title:'Using GitHub',steps:['Open Account settings and follow GitHub integration to connect the configured App. Select a repository you can access.','Use Source Control in a workspace to inspect revisions, compare changes and stage the exact saved files you intend to commit.','Review the commit and push to an authorized branch. For pulls or branch changes, review the preview and resolve conflicts before applying changes. Shared replacement can be blocked.']},
  {id:'reports-and-submissions',title:'Reports and submissions',steps:['Open the project overview and choose Academic workspace. Choose the report type, date range and sections, then generate a PDF or use available CSV and JSON exports.','Use documentation templates or Markdown project files to record the project design. Select the source, supporting documents and reports for a submission package.','Validate the package before downloading its ZIP. When working in a classroom, submit through the assignment to create an official attempt.']},
  {id:'faculty-guide',title:'Faculty guide',steps:['Open Classrooms and submit a faculty application. Once approved, use Create classroom and manage enrollment and delegated assistant permissions.','Use Create assignment, choose its submission and deadline rules, and publish it. Choose individual or team submissions as appropriate.','Open the submission queue to inspect the immutable attempt. Save a rubric version, evaluate manually, finalize the marks and publish the grade when ready.']},
  {id:'troubleshooting',title:'Troubleshooting',steps:['If realtime is unavailable or shows an unconfirmed save, check connectivity and project access. Keep the tab open or use Download draft before closing.','Check the selected runtime, relative source paths, stdin, and the Execution console when a program fails. For uploads check file type, size, quota, permissions and private storage configuration.','If GitHub or AI is unavailable, check that the integration is enabled and configured and that you still have the required access. If a project or classroom reports a permission error, ask its owner or instructor to verify your role.']},
] as const;

export const faq = [
  {category:'General',items:[
    ['What is CodeSync?','CodeSync is a collaborative coding and academic project management platform. It brings development, communication, project organization, documentation and academic workflows into one workspace.'],
    ['Who can use CodeSync?','Students, developers, project teams and educators can use it. Available tools depend on account permissions and deployment configuration. A restricted staging instance requires an operator-approved account.'],
    ['Do I need to install any software?','Use a supported web browser. Some runtimes download trusted browser assets the first time you run code.'],
    ['Is CodeSync free?','Access depends on the operator and the deployment. Local development uses the supplied source, and provider free tiers may have eligibility rules and quotas. AI, storage and other services can have usage limits.'],
    ['Is CodeSync a replacement for VS Code or GitHub?','CodeSync provides a connected browser workspace for collaborative coding and academic projects. Dedicated editors and Git platforms still serve broader development and version-control workflows.'],
    ['How do I get started?','Sign in or create an account, choose Open workspace, select New project, and invite teammates from Members.'],
    ['What happens if an external service is unavailable?','AI and GitHub actions depend on provider configuration and availability. Private binary transfers need configured storage, and realtime editing needs the collaboration connection. Check the reported error, preserve unsaved drafts and retry only when the service or access is restored.'],
  ]},
  {category:'Coding',items:[
    ['Which programming languages can I run?','Run JavaScript, TypeScript, Python and SQLite SQL in the browser. HTML and CSS use Website preview. The support table describes relative files, stdin and other limitations.'],
    ['Can I run C, C++, Java or PHP?','You can edit these languages, but CodeSync does not provide native execution for them. Rust and Go are also editing-only.'],
    ['Can I restore a previous version of my project?','Use a retained snapshot to view saved source or restore an individual file to a new path. Project restoration is owner-controlled and can be restricted in shared projects.'],
    ['Can I download my project?','Use Export ZIP for saved project files. You can also prepare a submission ZIP with selected source, documents, reports and a manifest. Pending edits may need to be saved before export.'],
  ]},
  {category:'Collaboration',items:[
    ['Can multiple people edit the same file?','Yes. Authorized collaborators can edit a shared file through the realtime server. Connectivity, access permissions and synchronization safeguards apply.'],
    ['Does CodeSync support offline editing?','A browser may retain local drafts for the signed-in account. Use Download draft when shown. Recovery depends on browser storage and continued access, and the workspace cannot guarantee that other offline collaborators have saved.'],
    ['Can I communicate with teammates?','Use private project chat or accepted direct messages. You can include attachments, code snippets and supported references.'],
    ['Does CodeSync support voice or video calls?','No. Communication is text-based. There is no screen sharing.'],
    ['Can I assign tasks to teammates?','Yes. Authorized users can assign tasks, set priorities and deadlines, and track progress on the project board.'],
    ['How are contributions tracked?','Reports separate recorded project activity, approximate editing signals and self-reported work. These records are supporting evidence and do not establish definitive authorship.'],
    ['What happens if I lose my internet connection?','Check the editor connection and pending save indicators. Keep the tab open if possible, download the draft when available, and confirm a server acknowledgment after reconnecting before assuming the change is saved.'],
  ]},
  {category:'AI',items:[
    ['Does CodeSync provide an AI assistant?','When Gemini is enabled and configured, you can ask for code explanations, debugging help, suggested changes and draft documentation. Availability and usage depend on provider quotas.'],
    ['Does the AI assistant automatically change my code?','No. An applicable suggestion is shown for comparison. You choose whether to accept it and confirm before the editor changes.'],
    ['Is my entire project automatically sent to AI?','No. Choose what to include and review the context before sending. Avoid selecting sensitive material and remove anything unnecessary.'],
    ['Can CodeSync help me prepare for a viva?','Yes, when AI is configured. Generate questions from selected material, practice with text answers, and review mock viva feedback. It is practice, not grading.'],
  ]},
  {category:'Academic',items:[
    ['Can I generate project reports?','Generate team, individual contribution or project reports from the Academic workspace. PDF, CSV and JSON are available where supported by the report.'],
    ['Can I submit my academic project?','Prepare and download a validated submission ZIP for an external hand-in. For an official CodeSync submission, submit the saved revision through an assigned classroom activity.'],
    ['Can faculty members create assignments?','Approved faculty can create classrooms, enroll students and publish assignments for individuals or teams. Delegated teaching assistant permissions are scoped.'],
    ['Does CodeSync automatically grade students?','No. Authorized educators perform official grading manually using the applicable rubric and publish marks when ready. Viva practice feedback does not count as a grade.'],
  ]},
  {category:'GitHub',items:[
    ['Can I import my GitHub repository?','Yes, when the operator configures the GitHub App and your authorized installation grants access to the repository. Choose the repository and review the import.'],
    ['Can I push my changes to GitHub?','With sufficient repository permission, stage saved changes, create a commit and push without forcing. Branch protection and synchronization safeguards still apply.'],
  ]},
  {category:'Privacy',items:[
    ['Can faculty members access my private conversations?','Classroom roles give authorized staff access to scoped class records and submitted work. Faculty access does not grant access to private conversations or AI practice sessions.'],
    ['Can other users access my private project?','Project access is controlled by membership and role. Invite only the people you intend to grant access to, check permissions and revoke membership when it is no longer needed.'],
  ]},
] as const;
