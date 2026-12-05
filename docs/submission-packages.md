# Submission packages

Owners and editors can prepare a private submission draft from Academic workspace. Choose the saved live tree, selected current files or one whole checkpoint as the source. Registered documentation, your own eligible saved reports and supporting files are optional. Validation reports blocking issues and warnings. Generate only after reviewing a prepared result. CodeSync prepares a local submission artifact for the user to review and distribute.

A ZIP has one `CodeSync-Submission/` root. Its available sections are `source/`, `documentation/`, `reports/` and `supporting-files/`. `SUBMISSION-MANIFEST.json` records package and schema versions, project, creator, source selection and saved snapshot ID where applicable. It lists included files, byte lengths, SHA-256 hashes, optional academic project metadata, selected reports, exclusions and validation warnings. `SUBMISSION-SUMMARY.md` points the recipient to the manifest.

Archives can be downloaded once at generation or retained in configured private Blob storage subject to existing project and per-file quotas. Retained downloads require the creator's active membership, even if the format URL is copied. Deleting a package drops the reference and the regular maintenance job can retire orphaned assets. Archiving a draft records status and preserves any retained asset. There are up to 25 records per creator per project. Without Blob credentials, turn off retention for a one-time download. An archive can include binaries only if their referenced private assets remain available.

## Classroom submissions

A private project package is preparation. Open an eligible classroom assignment and explicitly submit a validated package to create a retained academic attempt and receipt. Classroom policy can require a complete snapshot, additional deliverables and stricter file restrictions. Classroom attempts use separate retained storage and are evaluated from their frozen artifact. See [classroom submissions](academic-submissions.md).
