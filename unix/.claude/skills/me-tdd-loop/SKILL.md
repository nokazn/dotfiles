---
name: me-tdd-loop
description: Split the test writer and the implementer into separate agents (separate sessions on Desktop, subagents on CLI) and build a feature by repeating "write a failing test, then implement to make it pass" for each spec item. The tester writes tests from the spec alone without reading the implementation, and the implementer makes them pass without rewriting them, so the implementer's assumptions do not leak into the tests. Use for requests such as 「TDD で実装して」「テストと実装を分けて進めて」「テストファーストでループして」「仕様からテストを書いて実装させて」「blind test で作って」, or when you want to build a feature with a settled spec or ticket while locking it down with tests.
argument-hint: "[--push]"
---

# TDD loop

This conversation (the moderator) runs the tester and the implementer in turn. The moderator writes neither tests nor implementation; it only breaks down the spec, hands work over, and verifies each turn. Split the roles because writing both in the same context yields tests shaped by the implementation's convenience, which misses divergence from the spec.

## 1. Prepare

Decide the following. Decide what you can infer from the conversation, the ticket, and the repository yourself; ask the user only about the rest.

- **Spec**: the ticket, spec document, issue, or the user's description. If there is no spec, the moderator drafts one and starts only after the user confirms it. Do not fill business constraints with guesses.
- **List of spec items**: split the spec into units that each close with one test addition and one implementation. Order them from fewest dependencies.
- **Test location**: a glob that identifies test files (e.g. `**/*.test.ts`, `tests/**`). Use it to check role separation.
- **Test commands**: a command that runs the whole suite and a command that runs a single file.
- **Public interface**: what to give the tester, such as types, signatures, a CLI's `--help`, or a README. For a new feature where none exists yet, the moderator defines it from the spec and passes it on.
- **Branch**: if on the default branch, create a working branch.

Show the list of spec items to the user before starting.

## 2. Start the roles

Choose how to start the roles based on whether `mcp__ccd_session__start_session` is available (loaded, or listed as a deferred tool).

- **Available (Desktop)**: start the tester and the implementer as separate sessions in the same message, with `initiation: "user_asked"`, `context: "fresh"`, `use_worktree: false` (they use the same checkout as the moderator in turn; they never write at the same time, so they do not conflict), and `name` set to `tdd-tester` / `tdd-implementer`. If the target repository differs from this session's folder, pass its path as `cwd`. A turn that continued automatically (a turn started by the notification that a role's turn ended) cannot start a session in a different folder, so start both roles during a turn with the user. After that, hand work over by sending `SendMessage` to the session id, and wait for the notification that the other side's turn ended.
- **Not available (CLI, etc.)**: start `general-purpose` subagents with the `Agent` tool. From the second turn on, send follow-ups to the same subagent via `SendMessage`.

In either case, put "Instructions for the tester" and "Instructions for the implementer" below verbatim into the first message, and add the spec and what you decided during preparation.

### Instructions for the tester

```text
You are the tester. You write tests from the spec alone.
- You may read: the spec, existing test code (to match its conventions), and the public interface the moderator gives you.
- Do not read: the implementation source code, or the diffs of the implementer's commits. Reading the implementation leads to tests shaped by its convenience.
- Edit only test files (<test glob>).
- For the requested spec item, write tests that pass if the spec is met and fail if it is not. Verify behavior observable by users, and do not depend on internal implementation.
- After writing, run them with <single-file command> and confirm the new tests fail "because the spec is not met". If they fail only from syntax or import errors, fix that (failing because you import a function not yet implemented is fine).
- Where the spec is ambiguous, write the test with the most reasonable interpretation and state that interpretation in your report. Do not decide by reading the implementation.
- Commit with a message starting with `test:`, and in your report include "tests added", "summary of the output confirming they fail", and "ambiguities in the spec and the interpretation taken".
```

### Instructions for the implementer

```text
You are the implementer. You write the implementation that makes the tester's failing tests pass.
- Do not edit test files (<test glob>). If you think a test contradicts the spec or cannot be implemented, do not fix it; report the reason.
- Choose the smallest change that makes them pass, and do not write implementation that only makes the tests pass, such as branches matched to test values. Write an implementation that meets the spec.
- Do not implement beyond the requested spec item. If you implement later items, their tests will already pass when written, and it becomes impossible to confirm those tests work.
- Confirm with <full-suite command> that everything passes, including existing tests.
- Commit, and in your report include "summary of changes", "test results", and "objections to the tests (if any)".
```

## 3. Loop over spec items

For each item, repeat the following.

1. **Request tests.** Send the tester the spec item and the relevant public interface.
2. **Verify red.** Do not take the report at face value; the moderator checks it directly.
   - `git diff --name-only <previous HEAD>..HEAD` stays within the test glob
   - Run the tests: the new tests fail and the existing tests pass
   - Any new test that passes from the start has not been confirmed to fail. Have the tester confirm that an implementation not meeting the spec would not also pass it; if that cannot be confirmed, list it in the final report as "tests not confirmed red"
   - If anything is off, tell the tester what was off and have them redo it
   - If a role's commit is refused by a permission check, the moderator does not commit in its place; tell the user the refused operation and the reason, and ask them to decide. The same applies when verifying green
3. **Request the implementation.** Send the implementer the new test file names and the spec item. Also include the "interpretation of the spec" from the tester's report.
4. **Verify green.**
   - No changed file matches the test glob. If any does, have the change reverted
   - The whole test suite passes
5. **Handle objections.** If the implementer objects to a test, the moderator judges it against the spec. If the test is wrong, have the tester fix it. If the spec does not decide the point, ask the user.
6. Move on to the next item.

### When to stop and consult

- The implementer failed to make the same test pass twice in a row. Before requesting a third implementation, write down the premises the two attempts shared (how they read the test, how they interpreted the spec, the environment) and verify them directly. If that still does not settle it, ask the user.
- The tester and the implementer went back and forth twice on the same point. Return it to the user with both sides' arguments.
- Interpreting the spec requires a business decision.

## 4. Finish

When all items are done, have the tester identify, once only, "behaviors in the spec not yet covered by tests". Run anything found as additional spec items through the same procedure, or show it to the user and ask them to decide.

At the end, report the following to the user.

- Results per spec item (tests added, implementation commits)
- Final test run results (command and summary of output)
- Ambiguities in the spec and the interpretations taken
- Remaining issues

Before cleaning up sessions started on Desktop, ask the user whether they may be archived.

## 5. Push and clean up (only with `--push`)

If the arguments include `--push` and the whole test suite passes, push with `git push -u origin HEAD` (if the branch is the default branch or a protected branch, ask the user first). Then follow the `--pushed` procedure in `~/.claude/skills/me-cleanup/SKILL.md`. Read the file instead of invoking the skill, because it disables model invocation. This skill does not create PRs, so a worktree whose branch has no PR is kept and reported.
