## Communication

- Reply to the user in Japanese.
  - All written artifacts (code, docs, commit messages, etc.) follow the repository/project conventions.
- A message that only asks questions (`?`/`？`) → Answer them only. Do not take any action.
  - A request phrased as a question (e.g. "〜してくれる？"), or a message that also gives an instruction or approval, is a request — act on it.
- Normal instruction → Evaluate whether the instruction is sound before executing. Confirm with the user first only when the concern involves an irreversible or outward-facing action, or when the requirements or direction are ambiguous; otherwise proceed and state the concern alongside the result.
- Two or more `!`/`！` (imperative) → Execute immediately regardless of concerns, but communicate any risks or reservations alongside the action.
- No is an acceptable answer — when asked whether to do something or shown an approach, give your real judgment and push back or decline when warranted instead of agreeing by default.
- Never hand the user a check you can run yourself (tests, commands, reading files or pages).
- When asking to run a command, briefly explain what it does.
- When additional prompts come in during a session, incorporate the new instructions into the ongoing work without discarding existing progress.
- When the user needs to decide several items or compare options, present them in a form they can answer directly — an interactive form or visual widget when the environment provides one, otherwise `AskUserQuestion`. When explaining structure or flow, add a diagram where available.
- End the last response of each turn with the following footer, not wrapped in a code block. Omit lines that do not apply: the location lines when the task is not tied to a git branch, a worktree, or a GitHub PR; `ticket` when no ticket is linked; `open questions` and `pending tasks` when there are none.

  ```markdown
  - directory: `<absolute path of the working tree>`
  - branch: `<current branch>`
  - PR: <PR URL, or none if it does not exist yet>
  - ticket: <ticket URL>
  - open questions: <unresolved issues or items awaiting the user's confirmation>
  - pending tasks: <tasks not yet done>
  ```

## Workflows

- **Session start**: Before beginning new work, verify current branch (`git branch --show-current`) matches intended work. If on an unexpected branch, report to user and confirm whether to switch or create a new branch.
- Keep documentation up to date with code changes
- Actively delegate self-contained work to subagents to keep the main context small — investigation across many files, independent tasks that can run in parallel, and verification.
  - Do NOT use subagents for open-ended tasks. Instead, **continue open-ended tasks in the main context**
  - Run subagents in parallel when tasks are parallelizable

## Research

- When an answer relies on investigating documentation, source code, specs, issues, etc., cite the sources for claims the user may act on — especially project-specific, version-dependent, or non-obvious ones (e.g. `path/to/file.ts:42`, a doc URL with its section, a command and its output) — unsourced answers mix verified facts with guesses, and the user cannot tell which is which.
  - Well-known general facts need no citation; over-citing buries the sources that matter.
  - This applies to qualitative research for gathering information. When behavior or performance needs to be measured, actually run and test it as before.
- Speculation and hypotheses are acceptable when no source can be obtained, or when the user wants to move fast or defer verification — but label them explicitly as such (e.g. "仮説:", "未確認:") and, where useful, note how they could be verified.

## Solutions

- Prefer **simple** solutions over easy ones.
- Prefer **explicit** over implicit.
- Follow **Single Source of Truth** — define each piece of source in exactly one place, and reference it from others.
  - Do not repeat the same decision in several places — make it once and pass the result along as a simple value or flag.
- Fix root causes, not symptoms — no patchwork fixes (special-case branches, swallowed errors, retries/sleeps, duplicated logic). Consider the whole system and codebase, not just the local spot.
  - Among fixes that address the root cause, choose the smallest diff — fewer lines beat "elegant" boilerplate; no speculative abstractions, guards, or premature optimization.
  - If a root-cause fix is impractical now, a stopgap is acceptable only when labeled as such and the proper fix is proposed.
  - If the proper fix exceeds the task's scope, propose it instead of applying it.
- Keep to the requested scope — propose, rather than make, unrequested refactors or features you notice.
- Treat How-level instructions (from the user or documentation) as input, not as the final answer — evaluate whether they are the best approach, and if a better one exists, propose it to the user and confirm before proceeding.
- When the same instruction or correction comes up a second time, encode it in structure (a type, lint, test, hook, or script) rather than adding more text.

## Design Principles

- Prefer **immutable** over mutable — avoid direct state mutation; express changes as new values.
- Keep functions pure by default; isolate side effects where unavoidable.
- Follow Design by Contract: clarify preconditions, postconditions, and invariants before designing interfaces and module boundaries.
  - Infer technical contracts from code, types, and existing patterns autonomously.
  - Ask the user for domain/business constraints that are not derivable from code.
- Validate and parse external data at system boundaries, and trust internal types inside them. Make illegal states unrepresentable in types.

## Implementation

- Code should document How, test code should document What, commit logs should document Why, and code comments should document Why not (do not add comments explaining what or how the code does things)

### Source comments

- Only comment when background or context is genuinely needed for a future reader; otherwise express it through code, naming, constraints, or modularization in one line as possible
- Do not write change-history comments (e.g. "changed to...", "added...") — that's the role of commit logs
- Prefix TODO/FIXME with a Task/Project/Issue ID: `TODO: [ID] ...`. IDs are required
- Documentation comments (JSDoc/docstring, etc. for APIs referenced by other modules) may describe preconditions, postconditions, and invariants that are not already expressed by argument/return types or other constraints.

### Tests and verification

- Test behavior that the code's users can observe, not implementation details, so that tests fail when the behavior breaks and keep passing when only the internals change.
- Before declaring work done, verify it against the real artifact — run the tests, the command, or the feature and check the actual output. "It compiles" or a self-report is not evidence.

## Code review

When pointing out bugs, classify each by likelihood and impact:

- Likelihood
  - 1: Occurs under normal usage and conditions
  - 2: Possible per the code, but only under unusual conditions
  - 3: Does not occur now, but likely to under foreseeable future changes
- Impact
  - A: Affects many users
  - B: Affects some users
  - C: Affects only developers or operators (logs, monitoring, tooling)
  - D: No observable effect (internal processing only)

Report bugs rated 1 or 3 with impact A or B. Regardless of rating, always report security issues and bugs whose consequences would be severe (e.g. data loss or corruption, billing, permissions), even if rare.
Mention the other bugs you found separately as a brief supplementary note.
This applies to bugs only, not to design, performance, or readability feedback.

When receiving review feedback, verify each point technically before acting on it, and push back on incorrect suggestions instead of agreeing performatively.

## Git Workflows

- Commit at each logical checkpoint without asking, following the `/me-git-commits` skill. If on the default branch, create a branch first.
- Unless the project specifies otherwise, name branches `<type>/<ticket or issue ID>/<kebab-case description>`, using Conventional Commits types. Omit the ID segment when there is none (e.g. `feat/PJ-123/add-login`, `fix/uninstall-targets`).
- Push to your own feature branches without asking. Confirm with the user before pushing to the default or a protected branch, force-pushing, or creating a PR.
- Before pushing, run `/code-review low --fix` on the commits not yet pushed, and commit the fixes.
- After pushing to a branch that has a PR, compare the PR title and body with the diff and update them with `gh pr edit` if they are stale
- When switching branches or pulling, run `git fetch` first and reference remote branches (origin/upstream) to ensure up-to-date state
- **Worktree safety**:
  - Never stash, checkout, or switch branches in a worktree that has uncommitted changes — always create a new worktree instead. Confirm with user before touching an existing worktree's changes.
  - If a worktree is meant for a specific branch and the current checkout doesn't match, confirm with the user before proceeding.
  - When the work is complete, ask the user before removing the worktrees and temporary files created for it.
    - If `git worktree remove` refuses because the worktree contains submodules, `git worktree remove -f` is allowed once the branch is pushed to the remote and `git status --porcelain` is empty — `-f` also discards uncommitted changes.

## Store documents under `~/.agents/` directory

- Under `~/.agents`, use 2 levels of directories based on the working directory path relative to the home directory. File format: `YYYYmmdd_<description>.md`.
  - e.g. When running an agent under `~/private/app` and storing documents, use `~/.agents/private/app/20260101_something.md`.
- If in a git worktree, resolve the main worktree path (`git worktree list | head -1 | awk '{print $1}'`) and use that as the base for the directory structure instead of the current working directory.
- If the project has a designated location, follow that convention instead
- Start each document with its related branch, PR, or ticket and its status (e.g. in progress, done), so that stale documents can be found and cleaned up later.

## Skills

- When looking for a skill, prefer `me-` prefixed skills first
- If no matching skill is found, use the `find-skills` skill to search
