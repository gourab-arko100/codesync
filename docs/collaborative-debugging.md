# Collaborative debugging

Open Debugging from a project overview or workspace. An editor or owner creates a session with a title, problem description and invited project participants. Joined editors and owners can post notes, discussions, diagnostics, source references, bookmarks, fixes and task links. Invited viewers can inspect the session. Leaving stops posting while retaining invited access. Current project membership remains required for every read and mutation.

Browser execution remains local. JavaScript, TypeScript, Python and Website Preview can open the debugging sharing panel with a captured output after an explicit click. Review or edit the selected output and confirm the destination. The session stores bounded text and a browser-reported SHA-256 fingerprint of the run source or preview artifact. It does not verify that the posted output came from the stated run. The execution output and stdin stay local unless you explicitly share selected text. Likely credentials are redacted. Inspect the preview because secret detection is heuristic.

Open a file link in Monaco. Source bookmarks, diagnostics and proposed fixes can appear as gutter marks when the active text matches the saved revision. Marks disappear on mismatches. They are investigation annotations. Stack traces, test results and notes render as inert text. Step into, step over, step out, frame inspection, watches and executable breakpoints are unsupported.

Each session can contain up to 20 invited participants and 240 shared items. An active participant can record a problem summary, cause, solution, remaining issues and up to 12 supporting items from the session. The organizer can reopen a resolved session. Result or task entries remain linked to the session while its resolution is separately labeled as participant-reported. The project contribution feed stores generic debugging activity without the private session title or output.

Use Review this item with AI to open the private Gemini assistant for one selected item. Only its reviewed and approved context reaches Gemini. Session conversations and other output are not automatically uploaded. AI suggestions remain private and never run automatically.

## Phase 3C runtime output

SQL errors can be reviewed and explicitly shared with the SQLite runtime label. JavaScript, TypeScript and Python error sharing uses the existing review flow. Executions and test inputs stay local unless a participant chooses to share permitted output. Other participants do not execute shared content automatically.
