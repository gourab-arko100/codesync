# Classroom submissions

1. Open an active assignment and create or link an eligible project.
2. In the project **Academic workspace → Submission preparation**, select a complete source tree or saved checkpoint and the required supporting deliverables. Validate the package.
3. Return to the classroom, select the validated package, and confirm **Submit to this classroom**.
4. Open the recorded attempt to print the receipt or download the artifact.

The server serializes classroom submission mutations, uses a request ID to deduplicate retries, revalidates the private prepared selection, checks assignment policy, uses a saved source snapshot or creates one, and stores the complete ZIP and attempt in one database transaction. Required source, README, report, documentation, metadata, snapshot, per-file limits and extension rules are enforced when configured. ZIP validation checks structure and integrity. It does not evaluate academic correctness.

The receipt records the server timestamp, assignment and attempt, captured team roster, source snapshot, file manifest and SHA-256 fingerprint. An instructor or explicitly delegated submission reviewer can open the retained artifact. Students can read attempts that include them in the captured roster while actively enrolled. Later project edits and team changes do not alter the artifact. Project deletion can remove the live checkpoint record, while the independently retained ZIP preserves the submitted bytes and original snapshot identifier.

The database caps each compressed classroom ZIP at 2 MiB and total retained ZIP bytes at 24 MiB per classroom. The existing preparation builder also caps the total uncompressed content. Submitted checkpoints are protected from ordinary snapshot removal and automatic eviction. This stores a classroom submission inside CodeSync. External institution delivery is separate.

## Runtime guidance

Instructors can recommend JavaScript, TypeScript, Python, SQLite or HTML/CSS preview in the assignment policy. Students run code explicitly in the workspace before submitting. Official attempts and grading stay independent of runtime history and private tests. Execution of immutable submitted source from the faculty viewer remains open.
