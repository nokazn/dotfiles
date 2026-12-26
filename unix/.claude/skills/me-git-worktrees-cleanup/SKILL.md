---
name: me-git-worktrees-cleanup
description: Safely delete git worktrees whose branches are merged. Judge "merged" both by whether the branch is an ancestor of the default branch and by PR state (handles squash merges). Keep and report worktrees with uncommitted changes or unpushed commits. Use when asked 「マージ済みの worktree を消して」「worktree を掃除して」「使い終わった worktree を整理して」, or when you want to reduce worktrees as part of disk cleanup.
---

# git-worktrees-cleanup

Delete only worktrees whose branch is merged and whose deletion loses nothing.
Invoking this skill is itself the instruction to delete worktrees that meet the conditions. Do not delete those that do not; put them in the report.

## List

```bash
git fetch origin --prune
git worktree list --porcelain
```

Exclude the main worktree (the first entry) and worktrees that have the default branch or a long-lived branch such as `qa` checked out.
Do not name the loop variable that receives the path `path` (in zsh it is tied to `PATH`, and commands stop being found).

## Judgment

Check the following for each worktree. Target only those that are **merged** and have **nothing to lose**.

Merged (either):

- `git merge-base --is-ancestor <branch> origin/<default>` is true
- `gh pr list --head <branch> --state merged --json number,baseRefName,headRefOid` returns a PR whose `headRefOid` matches the branch head
  - Squash merges and merges into intermediate branches such as a release train are not caught by the ancestor check, so treat the PR state as authoritative
  - If the head does not match, commits were added after the merge. Exclude it unless it is an ancestor of the merge target (`origin/<baseRefName>`)

Nothing to lose:

- `git -C <worktree> status --porcelain` shows no changes to tracked files (no lines other than `??`)
- If there are untracked files (only `??`), do not delete; list the file names in the report
- All of the branch's commits are contained in either the merge target or `origin/<branch>`

## Deletion

```bash
git worktree remove <worktree>
```

- Do not run `git worktree prune` / `git gc`. If they run in an environment where other worktrees' paths are not visible, they also remove the registration of live worktrees
- Add `-f` only when `remove` refuses because of submodules, and only after re-checking that the judgment above holds
- Do not delete local branches. Ask the user whether to delete them after the report

## Report

```
## 削除した worktree
| worktree | ブランチ | 根拠 |
|---|---|---|
| <path> | <branch> | #<PR> merged → <base> / origin/<default> の祖先 |

## 残した worktree
- <path>（<branch>）— 未マージ（#<PR> open）/ 追跡済みファイルの変更あり / 未追跡ファイルあり: <files> / 未 push のコミットあり
```
