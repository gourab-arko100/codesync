# GitHub integration

Sign in with Clerk and open **Settings → GitHub integration**. Connect GitHub, install the configured GitHub App on selected repositories, and refresh the installation list. The repository browser shows repositories exposed to both the user and App installation. Search and visibility, language and sort controls operate on the selected provider page.

For a public import, enter an exact github.com HTTPS repository URL or owner/name. Select the default branch, an explicit branch/tag or commit and review the resolved commit, eligible source paths, byte estimate, excluded entries and license. Confirm to create a private CodeSync project. For private import, select the authorized repository from an installation. CodeSync does not add collaborators. Review license terms before redistributing any source.

Project owners can create repositories on GitHub, defaulting to private, using explicit public confirmation and optional provider starter options. Then install the App on the repository and link an existing branch. Linking records the comparison base and preserves both working copies. Without an initialized remote branch, create the branch on GitHub first. Branches, commits, pull requests and issues come from GitHub REST, with no fabricated data.

## Administrative pause

Administrators can pause and resume new GitHub operations with an audit reason. This control complements the deployment environment flag. Account disconnection and incoming authorization revocation remain available during a pause.
