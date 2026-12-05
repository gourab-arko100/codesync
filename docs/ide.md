# Workspace IDE

## Documents and views

The existing workspace keeps at most six file tabs open. Tabs can be pinned, reordered, closed individually or in groups and reopened from the recent list. Closing waits for the provider to confirm delivery of pending collaborative edits. A browser navigation warning covers pending updates when the browser supports it. While a tab is open, its Monaco view and undo stack stay alive when another tab is selected. The browser remembers a bounded collection of last view states when tabs are reopened during the same workspace visit.

Each open text file uses one Monaco model, Yjs document and Hocuspocus document provider. The providers share one reference-counted WebSocket per account/project in the page. A same-file split uses the same Monaco model and provider with independent selections and scrolling. A different-file split displays two already-open tabs. Closing the second group keeps its file tab available. The editor releases closed document providers and does not load files that the user has not opened. The Phase 1B authenticated cache and permission checks still apply.

The left explorer, chat, split and execution panel sizes are account/project-scoped browser preferences. Fullscreen and focus mode use browser and workspace controls. Editor preferences can be saved to PostgreSQL from the workspace or the account settings page. Light, dark, system and Monaco high-contrast themes are available. Monaco uses the selected font if installed, with a monospace fallback.

## Search and navigation

Search reads an authorized, consistent snapshot of saved active text files. Binary assets, Trash and local unsynchronized buffers are excluded. Filename or content search supports case sensitivity, whole words, regex and comma-separated include/exclude path fragments. The browser worker runs regex and can be cancelled or terminated after 1.2 seconds. The server bounds the snapshot to 150 files and 2 MiB of decoded UTF-8 text, with 128 KiB per file. The worker skips the part of a line after 16,000 characters and returns at most 300 matching lines. Results open the selected file at the matching line. Project-wide replacement is deferred.

Quick open searches file names and paths locally. The command palette offers only connected commands, including resizing/focus options through the IDE controls, split, runtime actions, formatting, navigation, export and project settings. See keyboard-shortcuts.md.

## Editor and problems

Monaco supplies syntax coloring, language detection from file extension, keyboard editing, find/replace, folding, multiple cursors and language-specific actions where supported. JavaScript, TypeScript and Python remain executable in the existing browser sandbox. Website preview is unchanged and uses the currently active buffer when appropriate. Other language templates are editing-only.

The Problems drawer shows markers reported for open Monaco models and source-located TypeScript transpilation errors. It does not infer source locations from arbitrary runtime output. Clicking an issue opens the line. The status bar shows the active cursor, selection length, language, line ending, indentation, synchronization, role, collaborator count and execution status. Editor shortcuts and diagnostics depend on Monaco's bundled language support. There is no full-language-server integration.

The project chat uses the existing Phase 1D conversation data and transport. Source selections, file references and execution output still require an explicit send.
