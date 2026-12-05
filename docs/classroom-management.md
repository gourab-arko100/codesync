# Classroom management

Approved faculty can create, edit, duplicate, archive and restore classroom configuration. Supply an IANA timezone, such as `Asia/Dhaka`, to display timestamps consistently. A duplicate contains the classroom settings only. Empty archived classrooms can be deleted after checking for enrollments, rubrics, assignments and announcements.

Generate a seven-day enrollment invitation and share its code or link directly. The classroom stores a SHA-256 hash. A link can be limited to one CodeSync account ID, or reused by eligible students until revoked or expired. Each student requests enrollment, then an instructor or delegated assistant approves it. The classroom row lock serializes approvals and enforces capacity. Removing a student or withdrawal ends access and preserves academic evidence.

The instructor chooses separate assistant scopes for roster access, enrollment, assignments, submissions, evaluation and announcements. Evaluators can save and finalize marks. Only the instructor can publish or revise grades and make individual adjustments. Editing classroom configuration and high-impact controls also require the instructor. The platform audit records approval, enrollment and moderation actions.

Announcements can be published, edited, scheduled, expired or archived. Immediate and scheduled deliveries use the existing durable notification feed. Run the existing reminders maintenance job for scheduled announcement, assignment and deadline notifications.

## Deadline extension alerts

Saving an extension creates an in-app notification for the active individual or team roster. Existing notification preferences apply, and saving the same effective deadline again does not duplicate the notice.
