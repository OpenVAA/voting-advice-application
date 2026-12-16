---
created: 2026-10-03
title: "Remove the three no-useless-assignment disables once eslint-plugin-svelte#1478 is fixed"
area: lint / apps/frontend
severity: low (lint hygiene; three scoped one-line disables of an upstream false positive)
source: Phase 169 operator ruling 2026-10-03 (ESLint 10 landed with three scoped disables, overruling PROH-169-07 for exactly these lines); replaces todo `2026-10-03-eslint-10-held-on-bindable-no-useless-assignment.md` (done)
re_check_trigger: "the v2.20 restack has landed (svelte-eslint-parser 1.10.1, sveltejs/svelte-eslint-parser#986, released 2026-11-03, holds the fix; installed 1.8.1)"
files:
  - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte (line 64, above `valid = $bindable(true)`)
  - apps/frontend/src/lib/components/video/Video.svelte (line 138, above `mode = $bindable(undefined)`)
  - apps/frontend/src/lib/dynamic-components/entityList/EntityList.svelte (line 45, above `itemsShown = $bindable(0)`)
  - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte (line 51)
  - yarn.lock
resolves_phase: 254
tags: [frontend, tooling, improvement]
keywords: [eslint, no-useless-assignment, bindable, eslint-plugin-svelte, lint-disable]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "none"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "adj v2.20:VIDEO-02"
  note: "Blocked on upstream fix; Video.svelte disable may vanish with v2.20 player split"
---

## Problem

ESLint 10's recommended `no-useless-assignment` reports write-only `$bindable` props as useless assignments. The
component writes the prop and the parent reads it through `bind:`, which the rule cannot see. This is an upstream false
positive: https://github.com/sveltejs/eslint-plugin-svelte/issues/1478 (open since 2026-02-23; eslint-plugin-svelte
3.23.0 was the newest release on 2026-10-03).

On 2026-10-03 the operator ruled to land ESLint 10 anyway, with one scoped disable above each of the three props:

```
// eslint-disable-next-line no-useless-assignment -- false positive on write-only $bindable prop; remove when https://github.com/sveltejs/eslint-plugin-svelte/issues/1478 is fixed
```

No other `no-useless-assignment` disable exists in the repository. Find them with
`git grep -n 'eslint-disable-next-line no-useless-assignment' -- ':!.planning'` (3 hits).

## When the upstream fix ships

1. Re-measure: the fixing `eslint-plugin-svelte` (or `svelte-eslint-parser`) release must be at least 7 days old.
   Move the catalog entry in `.yarnrc.yml` to it and run `yarn install`.
2. Remove one disable comment and run `yarn workspace @openvaa/frontend lint`. Expect a clean run: no
   `no-useless-assignment` error on that prop.
3. If it is clean, remove the other two and run `TURBO_FORCE=true yarn lint:check`. Expect exit 0, with the
   normalised findings list unchanged apart from the removed lines.
4. If the rule still fires, the fix has not landed for this pattern. Put the comment back and keep this todo open.

ESLint also reports a directive as unused once the rule stops firing on its line (`Unused eslint-disable directive`, a
warning). That warning is the other signal that the disables can go.

## Deferred by phase 253 (2026-12-14)

Measured at `e6d79ebb2` and again at the phase's merge `19b74a062`. Upstream fixed the false positive in `svelte-eslint-parser` 1.10.1 (sveltejs/svelte-eslint-parser#986, released 2026-11-03, which closed eslint-plugin-svelte#1478), but the installed parser is 1.8.1 (`yarn.lock`; `apps/frontend/package.json` asks `^1.6.0`; `eslint-plugin-svelte` 3.23.0), so the fix has not shipped here. There are now four disables: `MultiConstituencySelector.svelte:51` joined the three; each cites the upstream issue.

Why it waits: the bump changes `yarn.lock`, and `OpinionQuestionInput.svelte` and `Video.svelte` are changed by v2.20 (`origin/feat/voter-production-readiness`). After the v2.20 restack: `yarn up -R svelte-eslint-parser` to at least 1.10.1 (`yarn dedupe --check` must stay clean), then steps 2-4 above over all four disables.

## Resolution (phase 254, 2026-12-15)

Resolved by plan 254-09 ahead of the v2.20 restack (D-08).

- **Version:** `apps/frontend/package.json` asks `svelte-eslint-parser ^1.10.1` (was `^1.6.0`); `yarn up -R svelte-eslint-parser` resolved both ranges (`^1.10.1`, and `eslint-plugin-svelte` 3.23.0's `^1.7.0`) to one lock entry, **1.13.0** (released 2026-11-28, 17 days old, admitted by `npmMinimalAgeGate: 7d`). It holds the fix of 1.10.1 (sveltejs/svelte-eslint-parser#986). `yarn dedupe --check` is clean and a repeat `yarn install` changes nothing. Commit `c8c2f2d5a`.
- **Signal:** with the parser bumped and the directives still present, `yarn workspace @openvaa/frontend lint` reported `Unused eslint-disable directive (no problems were reported from 'no-useless-assignment')` on all four lines.
- **Removed lines** (commit `77d053e90`): `MultiConstituencySelector.svelte:51` (above `selectionComplete = $bindable(false)`), `OpinionQuestionInput.svelte:64` (above `valid = $bindable(true)`), `Video.svelte:138` (above `mode = $bindable(undefined)`), `EntityList.svelte:45` (above `itemsShown = $bindable(0)`). `MultiConstituencySelector` went first and linted clean alone; then the other three.
- **Lint proof:** `git grep -n 'eslint-disable-next-line no-useless-assignment' -- ':!.planning'` finds 0 lines. `TURBO_FORCE=true yarn lint:check` exits 0, and its normalised findings list (file, line, column, severity, rule) is equal to the pre-bump baseline: 17 warnings, none from `no-useless-assignment`. `eslint --print-config` on a frontend `.svelte` file gives `no-useless-assignment: [2]` under `svelte-eslint-parser@1.13.0`, so the rule stays on.
- **Served code:** each component compiled with `svelte/compiler` (client and server) before and after differs only by the removed comment line, so no E2E run was made (D-16).
- **Restack note:** v2.20 (`feat/voter-production-readiness`) still asks `^1.6.0`, locks 1.8.1 and carries the directives in `OpinionQuestionInput.svelte` and `Video.svelte`; on its restack keep `^1.10.1` and the 1.13.0 entry, and drop those two lines.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
