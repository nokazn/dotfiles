---
name: me-css-guidelines
description: Use when writing or reviewing CSS or Tailwind CSS code. Provides guidelines for layout, spacing, and class usage to avoid common pitfalls.
---

# CSS Guidelines

## Layout and spacing

### Do not casually use `flex flex-col` for vertical stacking

Child elements implicitly get `min-width: auto`, which can make them overflow horizontally.

**Decision criteria:**

| Use case | Recommended |
|-------------|------|
| Only want space between child elements | `space-y-*` |
| Want to distribute items evenly or stretch them | `flex flex-col` |
| Child elements may cause the `min-width: 0` problem | `flex flex-col` + explicit `min-w-0` on children |
