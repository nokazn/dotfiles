---
name: me-gh-code-review
description: Review a GitHub PR and add inline comments labeled ask / must / should / better / imo / nits (plus security when needed) as a pending review (draft), without submitting. Submit as REQUEST_CHANGES / COMMENT / APPROVE only after the user checks the content and gives OK. Use when asked 「この PR レビューして」「#123 見て」「レビューコメント付けて」, or when given a PR URL and asked to review it. Also use when asked to self-review your own PR.
---

# gh-code-review

A workflow that reviews a PR, stacks comments as a draft, and submits after the user approves.
Submitting notifies the author and cannot be undone. So have the user look at it while it is still a draft.

Follow [references/review-labels.md](references/review-labels.md) for comment labels. Read it before starting the review.

## 1. Understand the PR

If no PR number or URL is given, target the PR of the current branch.

```bash
gh pr view <pr> --json number,url,title,body,author,baseRefName,headRefName,headRefOid,closingIssuesReferences,reviews
gh pr diff <pr>
gh api repos/{owner}/{repo}/pulls/<pr>/comments   # existing inline comments
gh api user --jq .login                            # your own login name
```

- Read the spec from the PR body and the issues in `closingIssuesReferences`. Any spec you cannot determine here is grounds for an `ask` in the review.
- Do not repeat a point an existing comment already makes.
- When the diff alone is not enough to judge, read the surrounding code. If the repository is available locally, run `git fetch origin pull/<pr>/head`, then read with `git show FETCH_HEAD:<path>`. Do not switch the working tree.

## 2. Review

For each change in the diff, check in this order: bugs, consistency with the spec, security, UI/UX, conventions, maintainability.
If the repository has conventions (`CLAUDE.md`, `CONTRIBUTING.md`, lint config, skills such as `tcj-*-coding-guidelines`), use them as the standard.
Decide whether to report a bug using the classification in "Code review" in `~/.claude/CLAUDE.md`. Do not add bugs outside the reporting criteria to the draft; tell the user about them as a supplementary note in step 4.

Pick one label per finding (`security` is added on top). Write the comment body as follows.

- One finding per comment, 1–2 sentences. State the problem first, then how to fix it.
- Add the rationale (reproduction conditions, the relevant convention) in one sentence only when it is needed to understand the finding.
- Do not write restatements of what the code already shows, preambles, softening phrases, or praise.
- Show small, concrete fixes in a ```` ```suggestion ```` block. The author can apply it as is.
- Write in the same language as the PR body and code.
- Do not list aspects where you found no problems. Comments contain findings only.

## 3. Add as a draft (pending review)

Creating a review without `event` makes a pending review that is not submitted. Only you can see pending content.

First check whether you already have a pending review. GitHub allows only one pending review per person per PR.

```bash
gh api repos/{owner}/{repo}/pulls/<pr>/reviews \
  --jq '.[] | select(.state == "PENDING") | {id, user: .user.login}'
```

If you have a pending review, ask the user whether to delete the existing draft and recreate it, or keep it and look at it. Do not delete it silently.

Build the comments as JSON and create the review. `line` is the line number in the changed file, and only lines inside a diff hunk can be specified.
Put findings outside a hunk, or about the PR as a whole, in `body`.

```bash
gh api repos/{owner}/{repo}/pulls/<pr>/reviews --method POST --input - <<'EOF'
{
  "commit_id": "<headRefOid>",
  "body": "",
  "comments": [
    { "path": "src/foo.ts", "line": 42, "side": "RIGHT", "body": "[should] ..." },
    { "path": "src/bar.ts", "start_line": 10, "line": 14, "side": "RIGHT", "body": "[nits] ..." }
  ]
}
EOF
```

## 4. Have the user check it

Show the added comments as a list, ordered by label weight (must → should → ask → better → imo → nits).
Include the PR URL, and tell the user they can check the draft directly in the GitHub Files changed tab.

```
| ラベル | 場所 | 指摘 |
|---|---|---|
| must, security | src/api.ts:42 | ユーザー入力を SQL に直接埋め込んでいる |
| should | src/list.tsx:18 | 0 件のとき例外になる |
```

Also propose the submit type.

- There is a `must` → `REQUEST_CHANGES`
- No `must`, but there are findings → `COMMENT`
- No findings → `APPROVE`
- Your own PR → only `COMMENT` is available

If asked to revise, edit or delete the draft comments directly.

```bash
gh api repos/{owner}/{repo}/pulls/<pr>/reviews/<review_id>/comments --jq '.[] | {id, path, line, body}'
gh api repos/{owner}/{repo}/pulls/comments/<comment_id> --method PATCH -f body="..."
gh api repos/{owner}/{repo}/pulls/comments/<comment_id> --method DELETE
```

## 5. Submit

Run this only after the user gives an explicit OK that includes the submit type. Do not treat an impression like "the content looks good" as permission to submit; confirm the type.

```bash
gh api repos/{owner}/{repo}/pulls/<pr>/reviews/<review_id>/events --method POST \
  -f event=<REQUEST_CHANGES|COMMENT|APPROVE> -f body="<overall comment>"
```

`REQUEST_CHANGES` and `COMMENT` require `body`, so summarize the number of findings and the main must / should items in 1–2 lines.

After submitting, return the review URL.
