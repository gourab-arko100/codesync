# Source Control

Open Source Control from a project or the workspace activity bar. Access requires the linked project owner, active CodeSync account and their own GitHub authorization. CodeSync roles do not confer provider write access. There is one linked branch per project.

Changes compare server-saved Git blob fingerprints against the recorded GitHub tree. Added, modified and deleted paths are shown. Renames appear as delete/add. Synchronize editor changes before staging. The CodeSync-managed stage retains exact bytes, including deletions. Later saved edits do not update the stage. Compare base, saved and staged text using a read-only Monaco diff. Binary content is compared by fingerprint.

Preparing a commit creates one GitHub Git Database commit object from the selected blobs and tree, without updating the branch. GitHub sets its authenticated author/committer information. CodeSync separately records the initiating account. Confirm the specific prepared SHA to push it. Remote commit, push and pull history are distinct from local snapshots and replay.
