---
title: "The root workspace declares `glob` but nothing in the root imports it"
created: 2026-10-03
source_phase: 169-dependency-bump-to-latest-safe-versions
source_plan: 13
priority: low
suggested_phase: any cleanup slot
re_check_trigger: "any time"
tags: [tooling, improvement]
keywords: [glob, root-package-json, unused-dependency, cleanup]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
resolves_phase: 251
triage:
  date: 2026-12-13
  package: "repo"
  app: "none"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Quick win; still declared in root package.json"
---

# Consumer-less root `glob`

Measured in 169-10 and unchanged at the end of the phase: the root `package.json` declares `glob` (`^13.0.6`), but
`git grep` for `from 'glob'` / `require('glob')` in `tests/`, `scripts/` and the root `*.mjs` files exits 1. Only
`apps/docs/scripts/*` import `glob`, and `apps/docs` declares it itself. 169-10 bumped it with the docs declaration
rather than remove it, because the plan named a bump.

**What to do:** confirm with `git grep -n -E "['\"]glob['\"]" -- ':!apps/docs' ':!**/node_modules/**' ':!yarn.lock'`
that nothing outside `apps/docs` uses it (CLI calls in scripts included), then remove it from the root
`package.json`, `yarn install`, and run the root gates.

## Resolution (phase 251, 2026-12-13)

Root `glob` devDependency removed in 52a359127 after the grep found no importer or CLI call outside `apps/docs` (which keeps its own `glob`). Proof: `yarn install --immutable`, `yarn build` and `yarn test:unit` exit 0.
