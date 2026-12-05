# Contribution tracking

Open Contributions from a private project. The member charts show separate counts for authenticated project actions, authenticated editing signals and self-reported records. Filter by member, inclusive UTC date range and source. Opening a member summary shows their role and assigned tasks. The summary lists first task completions, distinct files with editing signals and self-reported categories. There is no overall score.

System records use the authenticated session identity. The task service emits a first-completion event once per task and records reviews, assignment changes, comments and other task actions. File and folder events use the existing project feed. Action records avoid source text, comment bodies, authentication credentials and private communication. Direct messages and execution output are excluded. Activity references can outlive a deleted object.

A Hocuspocus editing signal is at most one occurrence per project, document ID, authenticated editor and UTC hour. It is recorded in a bounded batch after a successful persisted document save. Duplicate signals within the same hour use a database conflict key. Reconnection can introduce activity in another hour. A signal counts an accepted update from a connection, and it cannot determine original authorship, exact line changes or time spent. Restored files receive new IDs, which are distinct from earlier IDs in this metric. Signals may be lost if the realtime process stops before a save or if the metrics write fails.

Owners and editors can create self-reported entries with a category, day, optional minutes and a task or project file. Only the author can edit or remove their record. System audit history records these actions without including the work details. Adding a supporting project file is available. Direct attachment uploads to a manual contribution record are pending.

The dashboard pages through 100 entries per source. The charts and counts describe the current page. Date filters narrow historical traffic. Documentation work can be logged under the Documentation category. An automatic documentation classifier and independently verified academic metrics are pending.

## Phase 2B review and debugging activity

The project feed includes authenticated review submissions, decisions, feedback, suggestions and resolved discussions. Review events can link to their immutable revision. Debugging activity is recorded with a generic label, and a session link is shown only to invitees. Private output and discussion text stay out of contribution records. File activity can open retained replay checkpoints. These actions are collaboration indicators and do not measure quality or determine grades.

## Academic exports

Report Center combines the authorized editing aggregates, matching completed tasks, self-reported entries, milestones and review decisions. Date filters use UTC. Editing signals are distinct editor/file/hour observations. Task counts use the filtered active set and the PDF identifies the task row cap. See [academic reports](academic-reports.md) for limits and interpretation.
