---
name: me-git-worktree-cleanup
description: git worktree のうち、ブランチがマージ済みのものを安全に削除する。マージ判定は default branch の祖先かどうかに加えて PR の状態でも行い（squash merge 対応）、未コミットの変更や未 push のコミットがある worktree は残して報告する。「マージ済みの worktree を消して」「worktree を掃除して」「使い終わった worktree を整理して」と頼まれたとき、ディスク掃除の一環で worktree を減らしたいときに使う。`--push` を付けると、未マージでもリモートに push 済みで手元にしかない変更がない worktree まで消す（「push 済みの worktree も消して」「作業中でも push してあれば消して」）。
---

# git-worktree-cleanup

ブランチがマージ済みで、消しても何も失われない worktree だけを削除する。
この skill を呼んだこと自体が、条件を満たす worktree の削除の指示になる。条件を満たさないものは消さずに報告へ回す。

引数に `--push` があるときは、マージ済みでなくても **リモートに反映済み** なら削除対象にする（作業中の PR の worktree も消える）。worktree はあとで `git worktree add <path> <branch>` で作り直せる。

## 一覧

```bash
git fetch origin --prune
git worktree list --porcelain
```

main worktree（先頭のエントリ）と、default branch・`qa` などの長寿命ブランチを checkout している worktree、detached HEAD の worktree は対象外。
ループで path を受ける変数に `path` は使わない（zsh では `PATH` と連動していて、コマンドが見つからなくなる）。

## 判定

各 worktree について次を調べ、**マージ済み**（`--push` のときは **マージ済み** か **リモートに反映済み**）かつ **失うものがない** ものだけを削除対象にする。

マージ済み（どちらか）:

- `git merge-base --is-ancestor <branch> origin/<default>` が真
- `gh pr list --head <branch> --state merged --json number,baseRefName,headRefOid` で、`headRefOid` がブランチの先頭と一致する PR がある
  - squash merge や、release train のような中間ブランチへのマージは祖先判定で拾えないため、PR の状態を正とする
  - 先頭が一致しないときは、マージ後にコミットが積まれている。マージ先（`origin/<baseRefName>`）の祖先でなければ対象外

リモートに反映済み（`--push` のときだけ）:

- `origin/<branch>` が存在し、`git merge-base --is-ancestor <branch> origin/<branch>` が真
  - `origin/<branch>` がない（未 push、またはマージ後にリモートで消えた）ときは、マージ済みの判定だけで決める

失うものがない:

- `git -C <worktree> status --porcelain`（`--ignored` なし）で追跡済みファイルの変更（`??` 以外の行）がない
- 未追跡ファイル（`??` のみ）があるときは消さず、ファイル名を挙げて報告する
- ブランチのコミットが、マージ先か `origin/<branch>` のどちらかにすべて含まれている
- `--push` で未マージのものを消すときは、ignore されたローカル設定も確かめる。`git worktree remove` は ignore されたファイルを確認なしで消すため
  - `git -C <worktree> ls-files --others --ignored --exclude-standard --directory` のうち、ベース名が `.env*` か `*.local*` のファイル
  - main worktree の同じパスにあり、`cmp -s` で同じなら消してよい。main からコピーしただけの `.env.local` はどの worktree にもあるため
  - main にない、中身が違う、または `cmp` を実行できない（権限で拒否されるなど）ときは消さずに報告する。中身は出力しない

## 削除

```bash
git worktree remove <worktree>
```

- `git worktree prune` / `git gc` は実行しない。他の worktree のパスが見えない環境で走ると、生きている worktree の登録まで消える
- `remove` がサブモジュールを理由に拒否したときだけ、上の判定を満たしていることを再確認してから `-f` を付ける
  - `--push` で未マージのものは、`-f` の前に各サブモジュールの HEAD がそのリモートに含まれているかも確かめる（`git -C <worktree> submodule foreach 'git branch -r --contains HEAD | grep -q .'` が成功する）。`-f` はサブモジュールの未 push のコミットも消す
- ローカルブランチは消さない。消すかどうかは報告のあとでユーザーに聞く。`--push` で消した未マージのブランチは作業中なので、削除の候補に含めない

## 報告

```
## 削除した worktree
| worktree | ブランチ | 根拠 |
|---|---|---|
| <path> | <branch> | #<PR> merged → <base> / origin/<default> の祖先 / origin/<branch> に反映済み（未マージ） |

## 残した worktree
- <path>（<branch>）— 未マージ（#<PR> open）/ 追跡済みファイルの変更あり / 未追跡ファイルあり: <files> / 未 push のコミットあり / ignore されたローカル設定あり: <files>
```
