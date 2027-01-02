---
name: me-git-worktrees-cleanup
description: Safely delete git worktrees whose branches are merged. Judge "merged" both by whether the branch is an ancestor of the default branch and by PR state (handles squash merges). Keep and report worktrees with uncommitted changes or unpushed commits. Use when asked 「マージ済みの worktree を消して」「worktree を掃除して」「使い終わった worktree を整理して」, or when you want to reduce worktrees as part of disk cleanup. With `--push`, also delete unmerged worktrees that are already pushed to the remote and have no changes that exist only locally (「push 済みの worktree も消して」「作業中でも push してあれば消して」).
argument-hint: "[--push]"
---

# git-worktrees-cleanup

Delete only worktrees whose branch is merged and whose deletion loses nothing.
Invoking this skill is itself the instruction to delete worktrees that meet the conditions. Do not delete those that do not; put them in the report.

When the arguments include `--push`, also target worktrees that are not merged but are **already on the remote** (this includes worktrees of PRs in progress). A worktree can be recreated later with `git worktree add <path> <branch>`.

## List

```bash
git fetch origin --prune
git worktree list --porcelain
```

Exclude the main worktree (the first entry), worktrees that have the default branch or a long-lived branch such as `qa` checked out, and worktrees with a detached HEAD.
Do not name the loop variable that receives the path `path` (in zsh it is tied to `PATH`, and commands stop being found).

## Judgment

Check the following for each worktree. Target only those that are **merged** (with `--push`, either **merged** or **already on the remote**) and have **nothing to lose**.

Merged (either):

- `git merge-base --is-ancestor <branch> origin/<default>` is true
- `gh pr list --head <branch> --state merged --json number,baseRefName,headRefOid` returns a PR whose `headRefOid` matches the branch head
  - Squash merges and merges into intermediate branches such as a release train are not caught by the ancestor check, so treat the PR state as authoritative
  - If the head does not match, commits were added after the merge. Exclude it unless it is an ancestor of the merge target (`origin/<baseRefName>`)

Already on the remote (only with `--push`):

- `origin/<branch>` exists, and `git merge-base --is-ancestor <branch> origin/<branch>` is true
  - If `origin/<branch>` does not exist (never pushed, or deleted on the remote after the merge), decide by the merged judgment alone

Nothing to lose:

- `git -C <worktree> status --porcelain` (without `--ignored`) shows no changes to tracked files (no lines other than `??`)
- If there are untracked files (only `??`), do not delete; list the file names in the report
- All of the branch's commits are contained in either the merge target or `origin/<branch>`
- When deleting an unmerged worktree with `--push`, also check ignored local settings, because `git worktree remove` deletes ignored files without confirmation
  - Check the files in `git -C <worktree> ls-files --others --ignored --exclude-standard --directory` whose base name matches `.env*` or `*.local*`
  - If the main worktree has a file at the same path and `cmp -s` finds them identical, it may be deleted, because every worktree has a `.env.local` that was merely copied from main
  - If main does not have it, the contents differ, or `cmp` cannot run (e.g. refused by permissions), do not delete the worktree; report it. Do not print the contents

## Deletion

```bash
git worktree remove <worktree>
```

- Do not run `git worktree prune` / `git gc`. If they run in an environment where other worktrees' paths are not visible, they also remove the registration of live worktrees
- Add `-f` only when `remove` refuses because of submodules, and only after re-checking that the judgment above holds
  - For an unmerged worktree with `--push`, before adding `-f`, also check that each submodule's HEAD is contained in its remote (`git -C <worktree> submodule foreach 'git branch -r --contains HEAD | grep -q .'` succeeds). `-f` also deletes unpushed commits in submodules
- Do not delete local branches. Ask the user whether to delete them after the report. Leave the unmerged branches of worktrees deleted with `--push` out of the candidates, because they are still in progress

## Report

```
## 削除した worktree
| worktree | ブランチ | 根拠 |
|---|---|---|
| <path> | <branch> | #<PR> merged → <base> / origin/<default> の祖先 / origin/<branch> に反映済み（未マージ） |

## 残した worktree
- <path>（<branch>）— 未マージ（#<PR> open）/ 追跡済みファイルの変更あり / 未追跡ファイルあり: <files> / 未 push のコミットあり / ignore されたローカル設定あり: <files>
```
