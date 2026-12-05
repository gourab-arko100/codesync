# AI coding assistant

Open AI assistant from the dashboard, project overview, or workspace header. A resizable workspace panel can coexist with editor tabs and project chat. The command palette and Monaco context menu open the assistant with a captured editor target. The execution console and Problems panel can attach a selected diagnostic.

Choose an action, add a request, and explicitly choose content such as saved files, a live buffer or selection, folders, project paths, description, or output. The review shows the exact system and user payload sent to Gemini. Remove unwanted context in the form and preview again. Each send requires confirmation. A stale preview must be rebuilt when saved files or conversation context change. CodeSync does not select all project files automatically.

Coding responses stream. Stop aborts the local request. Failed requests can be reviewed and resubmitted deliberately. Saved conversations are private and scoped to the same project as the request. Conversation lists and persisted turns are paginated. Users can rename or delete them and disable saving new coding turns. Responses are plain text or fenced code with basic token highlighting.

To apply a suggestion in the workspace, open from the target editor, select a code block, and preview insertion or replacement using Monaco diff. Confirm the exact edit. The application checks current permission, model identity, model version and captured content before applying it through the editor’s collaboration binding. This protects against changes already observed in the client model. A remote edit that arrives afterward can still merge through Yjs. Generated code is never executed automatically.

## Drafting academic documentation

From the Documentation tab, open the private AI Assistant and review the selected context before submitting it to a provider. Review uncertain facts and copy approved prose to an editable document or technical report section. Technical sections can record a **Reviewed AI draft** origin. Academic export does not draw from private AI history.
