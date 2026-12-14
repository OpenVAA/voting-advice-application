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
