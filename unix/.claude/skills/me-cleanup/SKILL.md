---
name: me-cleanup
description: After a PR is merged, clean up the worktrees, local branches, and temporary files created in that session.
disable-model-invocation: true
argument-hint: "[--pushed]"
---

Confirm that the PR worked on in this session is merged, that the branch tip matches the PR head, and that there are no uncommitted changes. Then delete the worktree with `git worktree remove` and the local branch with `git branch -D`, and also delete the temporary files created in the session. Do not delete anything that does not meet the conditions; report the reason instead.

When the arguments include `--pushed`, also delete with `git worktree remove` any worktree whose PR is created, even if not merged, whose branch tip matches `origin/<branch>`, and that has no uncommitted changes (including untracked files). In this case, keep the local branch so the work can be resumed.

Arguments: $ARGUMENTS
