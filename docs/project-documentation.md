# Project documentation

Open **Documentation** in Academic workspace. Editors and owners create template-backed Markdown files under `docs/` and organize them by category and position. Viewers can read saved documents. The Open in workspace link uses the normal Monaco and Yjs editor, including shared edits, rename and Trash. Removing the documentation listing leaves the source file available in the workspace. Restoring checkpoint content can recreate file identities and may require recreating the documentation listing.

The preview renders text, headings, simple lists and fenced code as React elements. It does not render raw HTML, execute scripts or load embedded resources. More elaborate Markdown syntax remains readable as text. Technical reports can use editable, reorderable user-written sections and selected saved documents. The stored report captures the saved text used for that export.

The AI Assistant link uses the existing private assistant. Select only relevant context, inspect the approval preview and approve the provider request explicitly. Review generated text before copying it into the technical builder or collaborative document. Label manually accepted sections as **Reviewed AI draft**. CodeSync stores the resulting text with that label and does not automatically apply model output to project documents.
