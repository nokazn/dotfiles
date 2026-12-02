---
name: me-cleanup
description: PR のマージ後に、そのセッションで作った worktree・ローカルブランチ・一時ファイルを片付ける。
disable-model-invocation: true
---

このセッションで作業した PR がマージ済みで、ブランチの先頭が PR の head と一致し、未コミットの変更がないことを確かめてから、worktree を `git worktree remove`、ローカルブランチを `git branch -D` で削除し、セッションで作った一時ファイルも消す。条件を満たさないものは消さずに理由を報告する。
