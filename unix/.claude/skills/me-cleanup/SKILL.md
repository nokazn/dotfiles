---
name: me-cleanup
description: PR のマージ後に、そのセッションで作った worktree・ローカルブランチ・一時ファイルを片付ける。
disable-model-invocation: true
argument-hint: "[--pushed]"
---

このセッションで作業した PR がマージ済みで、ブランチの先頭が PR の head と一致し、未コミットの変更がないことを確かめてから、worktree を `git worktree remove`、ローカルブランチを `git branch -D` で削除し、セッションで作った一時ファイルも消す。条件を満たさないものは消さずに理由を報告する。

引数に `--pushed` があるときは、未マージでも PR が作成済みで、ブランチの先頭が `origin/<branch>` と一致し、未コミットの変更（未追跡ファイルを含む）がない worktree も `git worktree remove` で削除する。作業を再開できるよう、このときローカルブランチは残す。

引数: $ARGUMENTS
