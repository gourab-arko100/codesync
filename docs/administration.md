# Administration

Ordinary project roles and platform roles are separate. Moderators can review reports and call the bounded messaging restriction action. Administrators can also view account and project metadata, quarantine projects, suspend and restore lower-role users, publish announcements and inspect audit records. Super administrators can additionally grant or revoke the administrator and moderator roles.

Configure CODESYNC_SUPER_ADMIN_IDS with a comma-separated list of exact trusted Clerk IDs, for example user_ExampleOne,user_ExampleTwo. Set it only in the web service environment. The roles are effective when those users have registered and signed in. Grant another trusted operator access before changing the configuration. Application actions cannot grant, remove, suspend or self-delete a configured super account. The person managing the environment can still change the allowlist.

Administrative project data contains metadata and aggregates. Source files and full conversation histories remain accessible only through existing project and conversation permissions. A quarantined project is withheld from members until restored. Suspended users retain data but cannot access authenticated CodeSync operations. The realtime services periodically check current authority. Do not use suspension as deletion.

Actions require a reason for role changes, restrictions, quarantine, report evidence access and report decisions. Repairs to Clerk-owned state and deployments are external operator responsibilities. Overview counts are recorded data. Thirty-day active users are distinct actors in the project activity relation, and recorded Blob bytes are not provider billing telemetry.
