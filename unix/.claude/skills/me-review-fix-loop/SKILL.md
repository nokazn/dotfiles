---
name: me-review-fix-loop
description: Have another agent with no implementation context (a separate session on Desktop, a subagent on CLI) review your changes, verify and fix the findings, and request a re-review, looping until no serious findings remain. Start a new reviewer every round so it is not swayed by earlier reviews or the implementation history. After the loop, push, and if a PR exists, request a GitHub Copilot review and loop on fixing and pushing until no findings remain. Use for requests such as 「レビューと修正をループして」「指摘がなくなるまで直して」「別エージェントにレビューさせて直して」「PR を出す前にしっかりレビューして」「Copilot のレビューまで回して」「review-fix loop」, or when you want to settle changes before pushing or creating a PR. Not for addressing PR review comments left by humans.
argument-hint: "[--push]"
---

# Review-fix loop

This conversation acts as the fixer and starts a new reviewer every round. The fixer knows how the changes came about, so it can judge whether findings are valid. The reviewer does not know that history, so it does not bring in the fixer's assumptions. Replace the reviewer every round to avoid lenient judgments swayed by how earlier findings were handled.

## 1. Prepare

Decide the following. Decide what you can infer from the conversation and the repository yourself; ask the user only about the rest.

- **Target**: the diff to review. Default: `<base>...HEAD` (base is the default branch or the PR's base branch). Commit any uncommitted changes first.
- **Checks**: the test, lint, type-check, and build commands to pass after every fix.
- **Review strength**: the effort to pass to `/code-review`. Default: `medium`.
- **Stop condition**: default: "a new reviewer returned 0 `important` findings".
- **Round limit**: default: 5.
- **Copilot round limit**: default: 3.

## 2. Request a review

Choose how to start the reviewer based on whether `mcp__ccd_session__start_session` is available (loaded, or listed as a deferred tool).

- **Available (Desktop)**: start it as a separate session with `initiation: "user_asked"`, `context: "fresh"`, `use_worktree: false` (it only reads, so it shares the same checkout), and `name` set to `review-r<round number>`. If the target repository differs from this session's folder, pass its path as `cwd`. However, a turn that continued automatically (a turn started by the notification that the previous reviewer's turn ended) cannot start a session in a different folder. In that case, ask the user whether to proceed to the next round, and start the session in the turn with their reply. Wait for the notification and receive the result.
- **Not available (CLI, etc.)**: start a new `general-purpose` subagent with the `Agent` tool. Do not ask the previous round's subagent to continue via `SendMessage`.

Include the following in the request to the reviewer.

```text
You are the reviewer. You were not involved in implementing this change.
- Run `/code-review <effort> <target>`. Do not add --fix, and do not edit files.
- For each finding, return the file and line, the severity (important / pre_existing / nit), the situation in which it occurs, and how to fix it.
- If "findings the fixer did not adopt in the previous round, with reasons" is given below, judge whether each reason is valid, and keep the finding if it is not.
<findings not adopted in the previous round, with reasons (from round 2 on)>
```

Do not pass the findings adopted in the previous round or how they were fixed. If you do, the reviewer tends to stop at checking those spots.

## 3. Triage and fix findings

Do not take the reviewer's report at face value. For each finding, read the code and verify it.

First, confirm that the reviewer looked at the target repository. `/code-review` looks at the working directory of the session that launched it, so a reviewer running in a different folder returns a review of a different repository. If none of the findings land on files in the target diff (`git diff --name-only <target>`) and they point at files that do not exist in the target repository either, discard that review and restart a reviewer running in the target directory. Findings on files outside the diff, such as a spec, are possible, so do not discard a review only because its files are not in the diff.

- **Valid `important`**: fix it in this round.
- **Valid `nit`**: fix it if the fix is small. If it is large, carry it to the final report. A `nit` that would revert a spot fixed in an earlier round arises because the reviewer does not know about the earlier fix; do not adopt it, and record it.
- **`pre_existing`**: outside the scope of this change, so do not fix it; carry it to the final report. However, treat it as `important` if this change made it more likely to occur or widened its impact.
- **Invalid finding**: do not fix it; record the reason in one line. Pass it with the reason to the next round's reviewer.

After fixing, run all checks and commit only once they pass. Do not commit a fix that fails the checks.

For each round, record the reviewer, the count per severity, the adopted findings and their commits, and the findings not adopted with reasons.

## 4. Stop

- Finish when the stop condition is met.
- When the round limit is reached, finish with the remaining findings attached.
- If the fixer and the reviewer disagree on the same finding for two rounds in a row, ask the user to decide, with both sides' arguments attached.
- If every fix keeps producing new `important` findings at the same spot, question the premise of the fix. Before changing the approach, write that premise down and verify it.

## 5. Push and request a Copilot review

Proceed only when you finished by meeting the stop condition in "4. Stop". If you finished because of a limit or a disagreement, do not push; go to "6. Report".

### Push

Push with `git push -u origin HEAD`. If the branch is the default branch or a protected branch, ask the user whether to push, and do not push until they say OK.

### Check prerequisites

Determine `<owner>/<repo>` below from `git remote get-url origin`, and add `-R <owner>/<repo>` to `gh pr`. This is because gh cannot infer the repository when the remote is an SSH alias (`git@<alias>:<owner>/<repo>`).

If the branch has no open PR (`gh pr view <branch> -R <owner>/<repo> --json number,state` fails, or `state` is not `OPEN`), skip the Copilot loop and report the reason in "6. Report". Creating a PR needs the user's confirmation, so do not create one here.

### Run the loop

1. Request a review with `gh pr edit <PR> -R <owner>/<repo> --add-reviewer "@copilot"`. Even if already requested, add it again after every push to request a re-review. If it fails (Copilot code review is not available in the repository, GitHub Enterprise Server, etc.), stop the loop and report the error as is.
2. Wait until Copilot's review of the pushed commit arrives. Run the following with `run_in_background: true` and wait for the exit notification. Do not set the polling interval or count yourself.

   ```sh
   head=$(git rev-parse HEAD)
   for _ in $(seq 60); do
     ids=$(gh api --paginate "repos/<owner>/<repo>/pulls/<PR>/reviews" --jq ".[] | select(.user.login == \"copilot-pull-request-reviewer[bot]\" and .commit_id == \"$head\") | .id") || exit 2
     [ -n "$ids" ] && { echo "$ids" | tail -n1; exit 0; }
     sleep 30
   done
   exit 1
   ```

   The output is the id of that review. If no review arrives after 30 minutes (exit code 1), or `gh api` fails (exit code 2), stop waiting and report it in "6. Report".
3. Fetch that review's inline comments with `gh api --paginate "repos/<owner>/<repo>/pulls/<PR>/reviews/<review_id>/comments"`. If there are 0, finish. Copilot posts a body-only review even when it has no findings.
4. Triage the findings by the same criteria as "3. Triage and fix findings". Copilot does not assign severities, so treat findings that cause problems if left unfixed as `important`, and the rest as `nit`. After fixing, run the checks, commit, and push.
5. Reply to the findings and resolve the ones you fixed. Follow "Comment format" and "Replying and resolving" in `~/.claude/skills/me-gh-address-pr-comments/SKILL.md` for the procedure and handling. Copilot is an AI agent, so you may reply without asking the user.
6. If you fixed anything, go back to 1. If you fixed nothing (you judged all findings invalid), finish, because requesting a re-review would only return the same findings.

Finish when the Copilot round limit is reached. If you did not adopt the same finding for two rounds in a row, ask the user to decide, with the finding and your reason attached.

## 6. Report

This skill does not create PRs. At the end, report the following to the user.

- The final state (branch, commit, PR) and the check results
- The record of each round (including Copilot rounds)
- If the Copilot phase was skipped or stopped partway, the reason
- Findings not fixed (severity and reason)
- What you did not verify

Before cleaning up review sessions started on Desktop, ask the user whether they may be archived.

## 7. Clean up (only with `--push`)

If the arguments include `--push` and the branch was pushed in step 5, finally follow the `--pushed` procedure in `~/.claude/skills/me-cleanup/SKILL.md`. Read the file instead of invoking the skill, because it disables model invocation.
