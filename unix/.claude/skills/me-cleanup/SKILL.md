---
name: me-cleanup
description: After a PR is merged, clean up the worktrees, local branches, and temporary files created in that session.
disable-model-invocation: true
argument-hint: "[--pushed] [--archive]"
---

Confirm that the PR worked on in this session is merged, that the branch tip matches the PR head, and that there are no uncommitted changes. Then delete the worktree with `git worktree remove` and the local branch with `git branch -D`, and also delete the temporary files created in the session. Do not delete anything that does not meet the conditions; report the reason instead.

When the arguments include `--pushed`, also delete with `git worktree remove` any worktree whose PR is created, even if not merged, whose branch tip matches `origin/<branch>`, and that has no uncommitted changes (including untracked files). In this case, keep the local branch so the work can be resumed.

When the arguments include `--archive`, archive this session after the cleanup by calling `mcp__ccd_session_mgmt__archive_session` with `session_id: "self"` (load it with `ToolSearch` if it is deferred). The argument itself is the user's consent, so do not ask again. The conversation ends with that call, so write the full report first and make the call last. Do not archive if anything was kept because it did not meet the conditions, so that the user sees the reason. If the tool is not available (e.g. on CLI) or refuses to archive (e.g. the session is pinned), tell the user the reason.

Arguments: $ARGUMENTS
