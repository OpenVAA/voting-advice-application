# Phase 209: decisions for operator review

The executors made these choices while the operator was away. Each one is the conservative, reversible option.

## 209-02: `admin_nomination_actions` semantics
- **Parent requests:** `link`, `create`, `accept` and `reject` act only on members that have a pending parent request. Any other member answers `not-found`.
- **Mixed members:** an action's members must all be candidates or all be organizations. The members of an `accept` must share one normalised requested name. Otherwise the row answers `failed`.
- **Merging into itself:** merging a party into itself answers `failed`.
- **New party names:** a created party's name values are trimmed and capped at 200 characters. An accept names the new party from the first member's request, with white space collapsed.
- **No-op writes:** a `confirm`, `unconfirm` or `symbol` that changes nothing writes and audits nothing, and answers `done`.
- **Pending requests:** `confirm` on a nomination with a pending request answers `failed`, because a trigger refuses it. The UI should not offer it.
- **Long symbols:** a symbol over 50 characters refuses the whole call with 22023, instead of failing that one row.
