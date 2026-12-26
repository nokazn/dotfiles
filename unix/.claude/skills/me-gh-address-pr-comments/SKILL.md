---
name: me-gh-address-pr-comments
description: Use when the user wants to fetch GitHub PR review comments and address them. Fetches inline code review comments and general PR comments using gh CLI, classifies each comment with the review labels shared with me-gh-code-review (ask / must / should / better / imo / nits, plus security), fixes definitive issues, and judges the validity of opinion-based suggestions (better / imo) before acting.
disable-model-invocation: true
argument-hint: "[<PR>] [--loop]"
---

# gh-address-pr-comments

A workflow that fetches PR review comments, evaluates the findings, and fixes them.

## Fetching comments

```bash
# Inline review comments (findings on code lines)
gh api repos/{owner}/{repo}/pulls/{pr_number}/comments

# General PR comments (conversation thread)
gh api repos/{owner}/{repo}/issues/{pr_number}/comments

# List of reviews (CHANGES_REQUESTED / APPROVED, etc.)
gh pr view {pr_number} --json reviews,comments,url,title
```

`{owner}` and `{repo}` are filled in automatically from the current repository. If no PR number is given, get it from the current branch:

```bash
gh pr view --json number,reviews,comments
```

## Classifying comments

The label definitions are in `~/.claude/skills/me-gh-code-review/references/review-labels.md`, shared with the reviewing side. Read it before classifying.

Classify a comment that has a label, such as `[must]`, by that label.
For a comment without a label, infer the closest label from the following signals:

| Inferred label | Signals |
|------|---------|
| `must` | bug / error / wrong / broken / must / 動かない |
| `should` | should / 〜すべき / 〜したほうがいい |
| `ask` | ? / why / what / how / なぜ / どうして |
| `imo` | imo / optional / consider / maybe / perhaps / could / might / I think / in my opinion / personal preference / 〜じゃないかな / 個人的に |
| `nits` | nit / nits / typo / 細かいですが |
| `security` (add-on) | security / vulnerability / 脆弱性 / injection / XSS |

## Processing flow

```
FOR each comment:
  IF security is attached:
    → Address it before the others, and reply whether or not it is addressed
  IF must / should:
    → Confirm it is technically valid, then fix it
    → If you decide not to fix a should, report the reason to the user
  ELSE IF ask:
    → Draft a reply explaining the implementation intent. If the answer shows a fix is needed, fix it
  ELSE IF better / imo:
    → Go to [Handling opinion comments]
  ELSE IF nits:
    → Fix it
```

### Handling opinion comments

```
1. Evaluate technical validity in the context of the codebase
  - Does it match existing patterns?
  - Does it have a clear benefit for performance / readability / maintainability?
  - Does it follow the project's conventions / style guide?

2. If you can judge it valid:
  → Fix it

3. If it is hard to judge (subjective / has trade-offs / lacks context):
  → Hold the fix and leave the decision to the user
  → Report the following:
      - The comment content
      - The trade-offs of fixing and of not fixing
      - A recommendation (if any)
```

## How to proceed with fixes

1. **Address one comment at a time** — do not batch
2. **Read the file before fixing** — check the context of the change
3. **Run the tests** — confirm the fix does not break existing behavior
4. **Report when done** — state clearly what you fixed and what you held, and ask the user whether it is OK
5. **Push to the remote branch** — push with `git ps`
6. **Tell the reviewer what was done via a comment on GitHub** — leave a comment saying which commit addressed it. Whether confirmation is needed and how to resolve depend on the commenter (see "Replying and resolving" below)

## Looping on bot reviews (`--loop`)

When the arguments include `--loop`, repeat re-review → fix for reviews by bots such as Copilot. Comments by humans are addressed only once, by the normal flow.

1. Address the existing comments up to replying and resolving. For bot findings, push without the confirmation in step 4 above. If you fixed no bot finding, finish.
2. Follow "Run the loop" in `~/.claude/skills/me-review-fix-loop/SKILL.md`, including its end conditions and the default Copilot round limit. Where it says to report in "6. Report", use the format below.
   - For a bot other than Copilot, request the re-review in the way that bot supports, and replace the login in the wait script with that bot's. If the bot has no way to request one and does not review on push, stop and report it.

## Report format

After finishing, report to the user in the following format:

```
## 対応済み
- [ファイル:行] コメント概要 → 対応内容

## ユーザー判断が必要なコメント
- [ファイル:行] コメント内容
  - 修正する場合: ...
  - 修正しない場合: ...
  - 推奨: （あれば）
```

## Comment format

After pushing, reply to the inline comment of the finding.

```sh
gh api repos/{owner}/{repo}/pulls/{pr_number}/comments/{comment_id}/replies -f body="📝 <commit hash> で対応"
```

### Replying and resolving

When you may reply and whether to resolve depend on the comment's author.
Another person's finding is for that person to close after confirming the fix, so do not resolve it on your own.

| Author | Reply | Resolve |
|------|------|------|
| You (`gh api user --jq .login`) or an AI agent | Send as is without asking the user | For ones you fixed, reply and then resolve |
| Anyone else | Show the reply to the user and send it after getting OK | Do not |

- AI agents are comments whose REST `user.type` is `Bot` (such as `copilot-pull-request-reviewer[bot]`), and those whose login is `Copilot`.
- Do not resolve comments you only replied to without fixing (answers to ask, imo you decided not to address, etc.), even if they are from you or an AI agent. This lets the user review them later.

Resolving needs the thread ID, so use GraphQL to look up the thread that the replied-to comment belongs to, then close it:

```sh
gh api graphql -f query='
  query($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        reviewThreads(first: 100) {
          nodes { id isResolved comments(first: 1) { nodes { databaseId author { login } } } }
        }
      }
    }
  }' -F owner={owner} -F repo={repo} -F number={pr_number}

gh api graphql -f query='mutation($id: ID!) { resolveReviewThread(input: { threadId: $id }) { thread { isResolved } } }' -F id=<thread_id>
```

Pick the thread whose `comments(first: 1)` `databaseId` matches the ID of the thread's first comment fetched via REST.

## Notes

- Resolved comments can sometimes be identified by `in_reply_to_id` or `position: null`. Skip comments that are already addressed
