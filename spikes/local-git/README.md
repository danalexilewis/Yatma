# Local Git probe

Run `node --test spikes/local-git/probe.test.mjs` from the repository root.
The probe uses Node's standard library and the system Git CLI. It creates and
cleans up two fixture workspaces and two bare repositories under a temporary
directory. Both repositories sit outside their workspace trees. The probe
uses only synthetic data and does not configure a Git remote.

The test checked these behaviors on macOS arm64 with Git 2.54.0 and Node
24.24.0.

- Standard Git listed the exact baseline tree and read both session versions.
  The allowlist consists of the fixture README, project Markdown and task
  Markdown. Credentials, metadata, journal staging, attachments,
  conversations and unlisted Markdown were absent from the baseline. The
  second session recorded a deletion.
- Each closed session kept its captured bytes even after newer edits reached
  the workspace. The newer open edit stayed on disk during publication.
- A real Git ref lock blocked publication and left the branch at the
  baseline. After removing the lock, retrying with the same snapshot
  succeeded. Repeating a publish after the ref advanced to that commit
  returned its ID and left the commit count unchanged. An outdated parent
  could not reset the branch. An unchanged snapshot produced no commit.
- The second account's checked history stayed unchanged after an attempt to
  publish the first account's snapshot. Standard Git verified both
  repositories with `git fsck --full`.

This establishes desktop filesystem and standard Git compatibility for the
fixture. The probe holds snapshots in memory and tests retries within the same
process. Durable queue recovery, storage quota, parallel publishers and Git
filesystem adapters on phones and in browsers remain unverified. The test has
no app integration.
