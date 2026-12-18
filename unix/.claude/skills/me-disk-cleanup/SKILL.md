---
name: me-disk-cleanup
description: Clean up disk space on macOS / Linux. Deletes old and huge files in tmp, caches of npm/yarn/pnpm/bun, Go, Rust (cargo), pip/uv and Homebrew, unused Docker images and build cache, old Nix generations, Xcode DerivedData, and old entries in ~/Library/Caches or ~/.cache, after showing their sizes and getting confirmation. Also reports space hogs that are not deletion targets (old runtime versions, Docker volumes, worktrees, local DB data, etc.). Use for requests like 「ディスクがいっぱい」「容量を空けたい」「何が容量食ってる？」「キャッシュを消したい」「tmp を掃除して」「docker のイメージを消して」「go clean して」「定期掃除」, or when work stops with No space left on device. Use this skill even for a request to delete just one specific cache, because it includes checks that avoid touching in-use files and git work.
---

# Disk Cleanup

Leave deciding what to delete, and deleting it, to the bundled `scripts/cleanup.ts`.
Building your own `rm -rf` or `find -delete` easily leads to accidents such as deleting in-use sockets or uncommitted clones, so ask the user first even when deleting something the script does not cover.

The script runs on bun (managed by mise). If `bun` is not found, ask the user whether you may run `mise install bun`.

```bash
SCRIPT=~/.claude/skills/me-disk-cleanup/scripts/cleanup.ts
"$SCRIPT" categories             # categories and whether each is available
"$SCRIPT" report [category...]   # print deletion candidates as TSV; deletes nothing
"$SCRIPT" run <category...>      # delete by category
"$SCRIPT" delete-tmp <path...>   # delete individual top-level entries under tmp
```

The report TSV has 5 columns: `category, size_kb, size, target, note`.
The `survey` report runs du over all of `$HOME` and takes 1–3 minutes; the other reports finish in a few tens of seconds combined.
Run `report survey` and the report for the other categories in parallel as separate Bash calls, both with timeout 600000.

## Steps

1. Note the free space with `df -h ~` (to compare afterwards).
2. Run `report`. If the user specified categories, only those; otherwise all of them.
3. Aggregate the results per category and show them as a table (see below).
4. Have the user choose which categories to delete. If the user named categories in the initial request, that is the choice, so proceed without asking again. However, confirm `tmp-review` and `tmp-large` one item at a time even if they were named.
5. Run `run` / `delete-tmp`, take `df -h ~` again, and report how much space was freed. If any category failed (the script prints `run failed`), report it along with the reason.

Match the category granularity to the wording of the request.
"Unused images" means only `docker-image`, not `docker-build-cache`.
"Go build cache" means only `go`, not `go-mod`.
"Only /tmp" means adding `CLEANUP_TMP_ROOTS=/tmp` to both report and run (by default `/tmp`, `/var/tmp` and `$TMPDIR` are scanned).
"Tell me if there is anything big" means lowering `CLEANUP_TMP_LARGE_KB` to around `102400` (100MB) so that recent large items also show up in `tmp-large`.

## Categories

| category | Target | What happens if deleted |
|---|---|---|
| `tmp` | Top-level entries in tmp with no file under them modified within 1 day | Basically nothing |
| `tmp-review` | Entries that meet the condition above but contain git repositories or worktrees with uncommitted or unpushed work | Work may be lost. Not deleted by `run tmp` |
| `tmp-large` | Entries modified within 1 day but 1GB or larger | May be output of work in progress. Not deleted by `run tmp` |
| `npm` / `yarn` / `pnpm` / `bun` | Package manager caches (for pnpm, only unreferenced items) | Re-downloaded on the next install |
| `go` | Build cache and test cache | The next build is slower |
| `go-mod` | Module cache | All modules are re-downloaded. Builds fail while offline |
| `cargo` | registry and git checkouts in `~/.cargo` | Re-downloaded on the next build |
| `docker-image` | All images not used by any container (including stopped ones). Tagged images are deleted too | The next pull / build is slower |
| `docker-build-cache` | All build cache | The next build is slower |
| `pip` / `uv` / `brew` | Each cache (for brew, old versions are deleted too) | Re-downloaded |
| `nix` | Generations older than 7 days and store paths not referenced from anywhere | You can no longer roll back to old generations |
| `xcode` | DerivedData, CoreSimulator caches, unavailable simulators | The next build is a full build (macOS only) |
| `user-cache` | Top-level entries in `~/Library/Caches` (macOS) or `~/.cache` (Linux) not modified for 30 days, excluding caches that have their own category | Apps recreate them |
| `survey` | Large items that are not deletion targets (see below). Cannot be `run` | — |

`tmp-review` and `tmp-large` are row kinds that appear in the `report tmp` output; they cannot be passed as category arguments.

Thresholds can be changed with environment variables: `CLEANUP_TMP_DAYS` (1), `CLEANUP_TMP_LARGE_KB` (1048576 = 1GB), `CLEANUP_CACHE_DAYS` (30), `CLEANUP_NIX_DAYS` (7), `CLEANUP_SURVEY_KB` (2097152 = 2GB).
When the user says something like "older than 3 days" or "500MB or more", pass it via environment variables and redo the report.

For tmp, hidden files, entries containing sockets, entries not owned by you, entries opened by a process, and names used by the system or Claude Code itself such as `claude-*` / `cc-socks` never appear as candidates in the first place.
If the user says "I want to delete everything from before 10/15" and all matching items are such exclusions, tell them as is why nothing was deleted.

## survey

Shows items that cannot be deleted without the user's judgment but often take up most of the space.

- Multiple versions of language runtimes (fnm, mise, nvm, proto, volta, rustup, pyenv)
- Playwright browsers, Trash
- Total of Docker volumes not used by any container
- Directories of `CLEANUP_SURVEY_KB` or more, up to depth 3 from `$HOME`. If a descendant exceeds the threshold, only the descendant is shown

For `large directory under HOME` rows, exclude those that overlap the categories above (`~/go/pkg/mod`, `~/Library/Caches`, etc.) before showing them.
The Docker Desktop virtual disk (`Library/Containers/com.docker.docker`) may not shrink right away even after deleting `docker-image` and the like, so note that.
For the rest, check what each directory is with `ls` or `git -C <dir> status -sb`, and describe it in a few words (e.g. local DB data, worktree, node_modules).

If the user wants to delete a survey item, guide them through or run the proper method for each, not the script.
For a worktree, `git -C <main repo> worktree remove <path>`; for runtimes, each tool's uninstall (`fnm uninstall <version>`, etc.); for Docker volumes, show the names with `docker volume ls -f dangling=true` and `docker volume rm` them one at a time.
For things whose contents may or may not be needed, such as local DB data, only suggest how to delete them.

## Presenting the results

Do not paste the TSV as is; summarize it as a table of total sizes per category.

```
| Category | Size | Contents |
|---|---|---|
| docker-build-cache | 10.1G | build cache |
| docker-image | 7.2G (10 images) | images not used by any container |
| yarn | 5.2G | ~/.yarn/berry/cache |
| tmp | 23M (97 entries) | tmp entries not modified for 1 day or more |
```

- Sort by size, largest first, and group 0 or few-KB items under "Other".
- For the contents of `tmp`, naming a few of the large ones is enough. Do not list 0K entries even if there are many.
- Show `tmp-review` and `tmp-large` separately from the table, one item at a time with path, size and note (`git-dirty:<repo>`, etc.), and ask whether to delete each. If a git note is attached, look at the contents with `git -C <repo> status -s` or similar, and state concretely what would be lost.
- `go-mod`, `docker-image` and `nix` have a large impact once deleted, so mention it briefly in the table's "Contents" or in a note. For `docker-image`, check which tagged images would be deleted with `docker images` and list the main ones.
- The size of nix cannot be measured in advance, so write "unknown".
- Show survey separately from the deletion candidate table, as "Large items not eligible for deletion", largest first.

## Don'ts

- Do not use `sudo`. Root-owned files and nix-darwin system generations are out of scope; if needed, have the user run it themselves.
- Do not `rm -rf` a `tmp-review` item whose note contains `git-worktree`. The worktree registration remains in the main repository, and cleaning it up then requires `git worktree prune`. prune can wipe out registrations of worktrees you cannot see all at once, so guide the user to `git -C <main repo> worktree remove <path>`.
- Do not run `docker system prune --volumes` or `docker volume prune`. Data volumes such as DBs are deleted all together.
- Do not `run` without showing the report.
