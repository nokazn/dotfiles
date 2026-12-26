---
name: me-gh-create-pr
description: Use when the user wants to open a GitHub pull request with `gh pr create`. Always runs `/code-review --fix` on the diff in a fresh-context agent before creating or updating the PR. Inspects the repository for a PR template under `.github/` and follows it when present; otherwise falls back to a Japanese default template (やったこと / やらないこと / Why・背景 / Before/After / 確認URL / 確認方法 / 観点 / 補足). Keeps each section concise instead of explanatory. For UI changes, captures before/after screenshots and attaches them side by side with `gh --attach`; when verification needs specific data, includes the SQL or scripts to prepare it in a collapsed details block.
---

# gh-create-pr

Workflow for creating a GitHub PR with `gh pr create`.

## Workflow

### 1. Check the state

Run the following in parallel:

```bash
git status
git rev-parse --abbrev-ref HEAD                                # current branch
git rev-parse --abbrev-ref --symbolic-full-name @{u} 2>/dev/null # whether upstream exists
gh pr view --json number,url 2>/dev/null                        # whether a PR already exists
gh repo view --json defaultBranchRef --jq .defaultBranchRef.name # base candidate
```

Once the base branch is identified, check the diff and commit history:

```bash
git fetch origin <base>
git diff origin/<base>...HEAD
git log origin/<base>..HEAD --oneline
```

### 2. Find a template

Search with absolute paths based on the repository root, so it works from any directory.

```bash
REPO_ROOT=$(git rev-parse --show-toplevel)
ls "$REPO_ROOT/.github/pull_request_template.md" \
  "$REPO_ROOT/.github/PULL_REQUEST_TEMPLATE.md" \
  "$REPO_ROOT/.github/PULL_REQUEST_TEMPLATE/" \
  "$REPO_ROOT/docs/pull_request_template.md" \
  "$REPO_ROOT/pull_request_template.md" 2>/dev/null
```

If there are multiple templates, as in `.github/PULL_REQUEST_TEMPLATE/`, read them and pick the one closest to the change. If unsure which to pick, ask the user.

### 3. Generate the body

#### When a template exists

Keep the template's structure and items **as they are**, and fill each section concisely based on the diff and commit history.

Append at the end only those of the following required items that the template lacks:

- やったこと
  - For a feature addition or change → do not go down to individual files, functions, or methods; describe the feature difference as the user sees it, concisely
  - For a refactor → describe what was reorganized; if needed, also describe how files, functions, or methods were reorganized
- やらないこと
- Why・背景
  - Put the URL of the related ticket first (see "How to include the ticket" below)
  - If developed with an AI agent, summarize in a table the decisions the user (human) made in design and implementation, with their reasons (see "How to include human decisions" below)
- Before/After
  - Include only for UI changes; place screenshots of the base branch and the current branch side by side in a table (see "Before/After screenshots" below)
- 確認URL
- 確認方法
  - If verification needs specific data, include the SQL or scripts to extract or create it in `<details>` (see "How to include test data" below)
- 観点
- 補足

#### When no template exists

Generate the body in the following format:

```markdown
## やったこと

- ...

## やらないこと

- ...

## Why・背景

- チケット: <URL>

...

| 判断 | 根拠 |
| --- | --- |
| ... | ... |

## Before/After

| Before | After |
| --- | --- |
| ![before](./before-list.png) | ![after](./after-list.png) |

## 確認URL

- ...

## 確認方法

1. ...

<details>
<summary>テストデータ</summary>

```sql
...
```

</details>

## 観点

- [ ] ...
- [ ] ...

## 補足

...
```

#### How to include the ticket

Put the URL of the ticket the work is based on at the top of Why・背景, so reviewers can trace the requirements and history.

- Look for the ticket URL or ID in the conversation, commit messages, and branch name. The branch name segment just before the last `/` (e.g. `PJ-123` in `feat/PJ-123/add-login`) is often the ticket ID if it contains a digit.
- If the URL is known, include it as is. If only the ID is known and not the URL, do not guess and build a URL; ask the user.
- If no ticket is found, ask the user whether there is a linked ticket. If they say there is none, write 「チケット: なし」.

#### How to include human decisions

In a PR developed with an AI agent, reviewers cannot tell from the code which choices were the human's intent and which were the AI's default choices.
Record the human's decisions in the Why・背景 table, so reviewers can distinguish "intended choices" from "choices open to revision".

- Include what the user chose, decided, or rejected about design and implementation: interpretation of the spec, scope boundaries, choice among design options, accepted trade-offs, rejecting the AI's proposal on implementation approach, and so on. Pick these up from questions the user answered in the conversation and from the user's correction instructions.
- Do not include decisions about work that does not concern the code's content, such as how to split PRs, how to proceed with branches, commits, and pushes, or the PR creation steps. They give reviewers no clue when re-examining the code.
- Do not include what the AI decided on its own.
- Write the reason in one line, as the user stated it. If no reason was stated, do not fill it in by guessing; ask the user.
- If no AI agent was used, do not create the table. If one was used but there are no human decisions, ask the user to confirm nothing was missed.

#### Before/After screenshots

Place Before and After of the same screen in the same state side by side, so reviewers can compare the difference at a glance.

1. Decide what to capture from the diff: the storybook of the changed component, or a real screen that uses the component.
2. Capture Before on the base branch. To avoid switching the working tree, create a separate working tree with `git worktree add <tmp-dir> origin/<base>` and start the dev server or storybook there.
3. Capture After on the current branch. Match the viewport, logged-in user, and displayed data to Before; otherwise differences other than the change get mixed in.
4. Capture with the `/screenshot` skill or the `/playwright` skill, and save as `before-<screen-name>.png` / `after-<screen-name>.png` in the same temporary directory as the PR body.
5. In the body, reference them by local path as in the table above. `gh pr create/edit --attach` uploads them and rewrites them to URLs on GitHub.

`--attach` is available in gh v2.99.0 or later and requires push permission to the repository.
If `gh --version` is too old, or the screen cannot be captured (e.g. it needs an external service integration or production data), leave `<!-- TODO: スクリーンショット -->` in the table cell and ask the user to provide it.
After creating the PR, ask the user before deleting the worktree and screenshots you created.

#### How to include test data

If the verification steps have preconditions such as "with an account in this state" or "when this data exists", include SQL or scripts so reviewers can prepare that data.
These tend to be long and break the flow of the body, so collapse them in `<details>`.

- Prefer extraction queries that find matching data among existing data; if none exists, write INSERTs or scripts to create it. For UPDATEs that rewrite existing data, also include the steps to revert.
- Write the target environment (local / development environment, etc.) in `<summary>` or in the preceding step. Do not include anything meant to be run in production.
- Do not include real personal data, credentials, or production IDs. Use dummy values, or have them fetched by an extraction query.
- Put a blank line after `<summary>` and before and after the code block. Without blank lines, GitHub does not render it as a code block.

### 4. Self-review (required)

Always do this before creating or updating the PR; never skip it. So as not to carry over the implementer's assumptions, have a separate agent without this conversation's context run `/code-review --fix` on the diff against base.

- Show the fixes to the user, and commit them with `me-git-commits`.
- Repeat until no `must` / `should`-level findings remain. If some still remain after 3 rounds, report to the user and ask for a decision.

### 5. Push to the remote

Run only when upstream is not set. Do not use flags that skip hooks, such as `--no-verify`.

```bash
git push -u origin HEAD
```

### 6. Create/update the PR

If no PR exists yet, create one.
Unless told otherwise, create it as a Draft.
If the branch name segment just before the last `/` contains a digit, treat it as an ID and prefix the concise title with `[ID] ` (e.g. `feat/PJ-123/add-login` or `PJ-123/add-login` → `[PJ-123]`, `feat/123/add-login` → `[#123]`):

```bash
git symbolic-ref --short HEAD | awk -F/ 'NF > 1 && $(NF-1) ~ /[0-9]/ { print $(NF-1) }'
```

Pass the body to PR creation via heredoc. **Use a single-quoted heredoc (`<<'EOF'`)**, so write backticks in the body **as is, without escaping**. If you mistakenly escape them with `\`, a literal `\` stays in the output and it does not render as code on GitHub:

```bash
gh pr create --base <base> --title "<title>" --assignee @me --body "$(cat <<'EOF'
<body>
EOF
)"
```

Good: `` `foo.ts` を編集 `` → `foo.ts` renders as code on GitHub
Bad: ``\`foo.ts\` を編集`` → renders as `\foo.ts\` on GitHub

When attaching screenshots, write the body to a file in the same directory as the screenshots, and pass it with `--body-file` and `--attach`.
This is because relative paths inside `--body-file` are resolved against that file's directory.

```bash
gh pr create --base <base> --title "<title>" --assignee @me \
  --body-file <tmp-dir>/body.md \
  --attach <tmp-dir>/before-list.png --attach <tmp-dir>/after-list.png
```

If only some attachments fail, the PR is created with the ones that succeeded and the command exits non-zero. Re-attach the failed files with `gh pr edit --body-file ... --attach ...`.

If the PR already exists, use `gh pr edit` to add missing content and to update or remove stale descriptions.

### 7. Add inline comments to diffs that look like delete + add

For files that GitHub cannot detect as renames and shows as a deletion and a new file, reviewers cannot follow what changed.
Post the diff from the old file as an inline comment on the new file. Make it a comment that is published immediately, not a review draft.

Targets are pairs that are split into delete and add in the normal diff but are detected as renames when the similarity threshold is lowered:

```bash
git diff --name-status origin/<base>...HEAD           # split into D and A
git diff --name-status -M20% origin/<base>...HEAD     # detected as R
```

Post it as a file-level comment on the new path. If the diff is long, collapse it in `<details>`:

```bash
gh api repos/{owner}/{repo}/pulls/<pr>/comments --method POST \
  -f commit_id=<headRefOid> -f path=<new-path> -f subject_type=file \
  -f body="$(printf '`%s` からの差分\n\n```diff\n%s\n```' "<old-path>" "$(git diff --no-ext-diff -M20% origin/<base>...HEAD -- <old-path> <new-path>)")"
```

When updating the PR, check whether a comment on the same path already exists, and do not post duplicates.

After creating/updating, return the PR URL.

## Writing style

- **Put conciseness first.** To lower the reader's load, keep each bullet to one self-contained line; do not write multi-line explanations or paragraphs.
- Do not add parenthetical notes (`（〇〇のため）`, `（後続タスクで対応）`, etc.). Gather reasons in the Why section; do not put them in body bullets. When you feel like adding a parenthetical note, first question whether the information is really needed.
- Do not repeat in the body what "you can tell by reading the code". In particular, explanations using specific variable names, file names, or field names are unnecessary. Focus on the changes from the user's point of view.
- For sections with nothing to say, keep the heading and write 「なし」 as the body. This keeps consistency with the template. Do **not leave** the template's placeholders (e.g. empty tables, half-written bullet lists); **delete** them and replace with 「なし」.
- List 「観点」 as `- [ ] ` checkboxes so they can be checked off during review.

Good:

```
### やったこと
- Form 型を salepoint モジュールに分離
- entity-components/store を salepoint にリネーム
```

Bad (long text, parenthetical notes, added subheadings):

```
### やったこと

#### 1. salepoint モジュールの新設
- domain/entities/store/ のうち salepoint 登録（フォーム・検証・変換）に関わるものを domain/entities/salepoint/ として独立モジュールに分離
  - 移設対象: Form* 型、DISTRIBUTION_REGION_TYPES 系定数（OpenAPI の salepoints エンドポイントとして概念が分かれているため）
```
