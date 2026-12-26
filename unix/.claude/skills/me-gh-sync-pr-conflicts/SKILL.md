---
name: me-gh-sync-pr-conflicts
description: Update your own open PRs that conflict with their base branch and resolve the conflicts. For PRs whose base is not the default branch (stacked PRs), resolve from the parent down. Use for scheduled runs (once a day), and when asked 「自分の PR の conflict を直して」「PR を最新化して」.
---

# gh-sync-pr-conflicts

Bring your own PRs up to date with the latest base branch.
Invoking this skill is itself the instruction to merge and push. Do not stop to confirm with the user.

## Targets

```bash
gh pr list --author @me --state open --json number,headRefName,baseRefName,mergeStateStatus
```

Target PRs whose `mergeStateStatus` is `DIRTY` (has conflicts).
For a PR whose `baseRefName` is not the default branch, process the parent PR (the one whose `headRefName` matches this PR's `baseRefName`) first.
After updating a parent, have its children merge in the parent's new head, whether or not they conflict.

## Policy

- Update with **merge**. Do not rebase (the setup uses `pull.rebase = false`).
- Push with `git ps`. Do not force push.
- After resolving conflicts, stage with `git ac`, which detects leftover conflict markers.
- If the working tree has uncommitted changes, do not work in that checkout. Create a separate work location with `git worktree add`.

## When to stop

For a PR that hits any of the following, run `git merge --abort`, do not push, and put it in the report. Do not process that PR's children either.

- Resolving the conflict requires a judgment about spec or intent (you cannot decide which change to keep)
- After resolving, the repository's tests or lint fail

Prefer stopping and reporting over resolving by guess and pushing.

## Report

```
## 最新化した PR
- #<number> <title> — <base> を取り込み（conflict: あり/なし）

## 止めた PR
- #<number> <title> — <理由>、conflict しているファイル
```
