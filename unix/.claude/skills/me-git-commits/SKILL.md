---
name: me-git-commits
description: Use when committing staged changes. Splits diff by Conventional Commits category, generates a message per commit, and appends task/project ID from branch name if present.
---

# Claude Commit

Skill that generates commit messages in Conventional Commits format and runs the commits.

Write commit messages in **English**, basically in one line.

## Conventional Commits

### type prefix

| prefix     | Description                                                    | Category |
| ---------- | -------------------------------------------------------------- | -------- |
| `feat`     | New feature or change to an existing feature                   | A        |
| `fix`      | Bug fix                                                        | A        |
| `perf`     | Performance improvement                                        | A        |
| `refactor` | Code change that is neither a bug fix nor a feature addition   | A        |
| `build`    | Change that affects the build system or external dependencies  | A        |
| `ci`       | Change to CI configuration or scripts                          | A        |
| `test`     | Adding or fixing tests                                         | B        |
| `docs`     | Documentation-only change                                      | B        |
| `style`    | Change that does not affect code meaning (whitespace, formatting, etc.) | C |
| `chore`    | Other maintenance                                              | —        |

### range prefix

- For a change whose scope can be narrowed, add the name of the subsystem / package / domain that shows the scope in `()` after the type prefix
  - Add a name in the range prefix only if it is used across the system and widely understood
- Up to 3 names may be listed, joined with `,`; if there are more, omit the range prefix entirely

e.g. `fix(web,admin)`

## Workflow

### 1. Check the diff and decide how to commit

```bash
git diff --cached  # staged
git diff           # unstaged
```

- **If there are staged changes**: generate a commit message for them as is and commit (go to step 2)
- **If there are no staged changes**: split the unstaged changes by the following policy, and repeat `git add` → commit
  - Split category A changes into one commit per topic
  - Put category B changes into the related category A commit. If there are only B changes, commit them on their own
  - In principle, include category C changes in the related commit. If they are only formatter settings or pure formatting changes, commit them on their own
  - Group changes that fit none of these under `chore`

### 2. Run the commit

Treat the branch name segment just before the last `/` as an ID only if it contains a digit (e.g. `feat/PJ-123/add-login` or `PJ-123/add-login` → `PJ-123`, `feat/add-login` → none):

```bash
git symbolic-ref --short HEAD | awk -F/ 'NF > 1 && $(NF-1) ~ /[0-9]/ { print $(NF-1) }'
```

If there is an ID, add it as the second line when committing (write a digits-only issue number as `Refs #123`):

```bash
# When there is an ID
git commit -m "<generated message>" -m "<ID>"

# When there is no ID
git commit -m "<generated message>"
```
