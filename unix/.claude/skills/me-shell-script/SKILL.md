---
name: me-shell-script
description: Use when writing or editing shell scripts (.sh files). Provides conventions for shebang, safety options, variable declarations, and Bash idioms used in this repository.
user-invocable: false
---

# Shell Script Guidelines

## Required header

Put the following at the top of every .sh file:

```bash
#!/usr/bin/env bash

set -euo pipefail
```

## Variable declarations

```bash
# Global constant
readonly REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Local variables (inside functions)
local -r name="value"   # read-only
local name="value"      # mutable
```

## Bash idioms

```bash
# Conditionals: use [[ ]], not [ ]
[[ -n "$var" ]] && echo "not empty"
[[ "$path" == *.sh ]] && shellcheck "$path"

# Command substitution: use "$()", not backticks
result="$(command arg)"

# Get the script's directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Read from stdin (pipe-friendly)
while IFS= read -r line; do
  echo "$line"
done
```

## Functions

```bash
# @param {string} - description of the argument
# @return {void}
function my_function() {
  local -r input="$1"
  # ...
  return 0
}
```

- Use snake_case for function names
- Always quote variables: `"$var"` (prevents glob expansion and word splitting)

## Error handling

```bash
# Check that a command exists
if ! command -v jq >/dev/null 2>&1; then
  echo "jq is required" >&2
  exit 1
fi

# Check that a file exists
[[ -f "$file" ]] || { echo "File not found: $file" >&2; exit 1; }
```

## Lint

Run `shellcheck <file>.sh` after editing.
