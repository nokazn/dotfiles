---
name: me-keep-ai-doc-up-to-date
description: Record policies and rules about AI behavior in documentation (CLAUDE.md, rules, or me- skills) so they carry over to future conversations. Use when the user gives instructions such as 「再発防止」「次回から〜しないように」「同じミスを繰り返さないように」「ルール化して」「ドキュメントに残して」「CLAUDE.md に書いて」「今後こう振る舞って」. Choose where to edit with the decision tree "conventions for specific file types go in a rule; topics confined to a specific domain/task go in a me- skill; general policies go in the CLAUDE.md at the appropriate level".
---

# Keep AI Doc Up To Date

A documentation update flow that carries AI misbehavior fixes and new policies over to future conversations.

Memory (`~/.claude/projects/.../memory/`) is the place to accumulate facts learned from individual conversations,
but general development principles and conventions that should be referenced repeatedly are better recorded in the project's CLAUDE.md or a me- skill,
because they are then referenced reliably regardless of context.

## Decision flow

### Step 1. Decide where to edit

Apply the following in order, and choose the corresponding destination at the first match:

1. **Is it a coding convention for specific file types?** (e.g. how to write CSS/Tailwind)
   - Yes: edit or create `~/dotfiles/unix/.claude/rules/<name>.md` with the target globs in `paths`, and list a new file in `~/dotfiles/modules/files/files.txt`

2. **Is it confined to a specific domain, technology, or task?** (e.g. shell script conventions, generating git commits, how to use a specific tool)

- Yes:
   - If a matching `me-` skill already exists, edit that skill's SKILL.md
   - If no matching skill exists, propose creating a new `me-<domain>` skill to the user, and once they agree, prompt them to use the `skill-creator` skill
- No: go to Step 2

3. **Is it a general policy, workflow, or principle?** (e.g. re-reading before editing, documentation update policy, communication style)
   - Yes: edit the CLAUDE.md at the appropriate level (decided in Step 2)

### Step 2. Decide the CLAUDE.md level

Walk up the parent directories from the current working directory, and decide in order of priority:

1. **Is it project-specific?**
   - Walk up the parent directories from the current working directory; the first `CLAUDE.md` found belongs to the project
   - Do not touch other projects' CLAUDE.md files, because each project manages its own
   - If the project has no `CLAUDE.md` yet and the rule should be kept as a project-specific rule, create one at the project root

2. **Is it common to all projects?**
   - Edit the actual file: `~/dotfiles/unix/AGENTS.md`. Put rules that only apply to Claude in `~/dotfiles/unix/.claude/CLAUDE.md`, which imports it
   - `~/AGENTS.md` is a symlink managed by Nix home-manager (pointing into the Nix store), so **do not edit it directly** (it is read-only and is overwritten on rebuild)
   - After editing, home-manager may need to be re-applied for the change to reach the symlink target. Tell the user

## Notes on editing

### Prefer updating existing text

If an existing item covers the same topic, **update the existing item instead of adding a new one**. Duplicate text becomes maintenance debt later.

### Add the "Why"

Write not only "what not to do" but also the reason. With a reason, an LLM can make judgments that fit the context even in unexpected cases.

Bad example:
```
- Always use the `-m` option when committing
```

Good example:
```
- Complete commits with the `-m` option (interactive input that opens an editor stalls in this environment)
```

### Avoid commanding tone

Do not overuse strong commands such as `ALWAYS` / `NEVER`. Explaining the background, purpose, and conditions of application lets the model behave appropriately in edge cases. Use emphasis only for constraints that truly cannot be compromised.

### Add concrete examples and contrasts

Beyond abstract rules, adding bad/good examples or "in this case, do this" contrasts makes it easier for the model to judge the scope of a rule.

## When proposing a new me- skill

When conventions or procedures to reuse in a new domain emerge as a coherent set, propose to the user to extract them as `me-<domain>` using the `skill-creator` skill. Create it at `~/dotfiles/unix/.claude/skills/me-<domain>/SKILL.md`.

## Updating this skill itself

If, while using this skill, you notice gaps or errors in the decision flow or notes,
update this skill itself in the same way (`~/dotfiles/unix/.claude/skills/me-keep-ai-doc-up-to-date/SKILL.md`).
