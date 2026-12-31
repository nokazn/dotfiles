# Review comment labels

The reviewing side (me-gh-code-review) and the addressing side (me-gh-address-pr-comments) use the same definitions.
A label tells "how far the writer expects the author to act". It does not guarantee the finding is correct.

## Format

Write the label in square brackets at the start of the comment, then a half-width space, then the body.

```
[should] 0 件のときに `items[0]` を参照していて例外になる
[must][security] ユーザー入力をそのまま SQL に埋め込んでいる
```

`security` is an add-on tag, not a severity. Do not use it alone; put it after `must` / `should` / `better`.

## Labels

| Label | Criterion | Expected action from the author |
|---|---|---|
| `ask` | The intent or spec cannot be read, so the reviewer cannot judge | Answer. Depending on the answer, it becomes a finding with another label |
| `must` | Large impact on users, such as a bug or a mismatch with the spec | Always fix before merging |
| `should` | Likely to lead to a defect or harm to users if left as is | Fix by default. If not fixing, reply with the reason |
| `better` | Fixing improves things, but the current state is not a problem. Violations of written conventions or rules also go here | Fix if there is time. May be deferred to another PR |
| `imo` | An internal point affecting maintainability that is not a convention or rule | The author decides whether to adopt it |
| `nits` | Small points that do not affect behavior, such as typos or wrong comments | Fix if easy |
| `security` | There is a security risk (add-on tag) | Follow the combined label. Reply whether or not it is addressed |

## When unsure

- Split `must` and `should` by whether the impact is certain or possible. If you can explain the reproduction conditions, use `must`.
- Split `should` and `better` by whether anyone is hurt if it is left as is. Assign UI/UX findings to one of them by this criterion too.
- If it is written in the conventions, use `better`; if it is an unwritten preference or design opinion, use `imo`.
- Even if it looks like a mismatch with the spec, use `ask` instead of `must` when you cannot confirm the spec from the PR body or the linked issue. Asserting without knowing the spec invites fixes that break a correct implementation.
