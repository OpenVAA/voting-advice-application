---
created: 2026-12-14
title: "account-access/index.ts has 3 ESLint errors, and yarn lint:check does not lint the Edge Functions tree"
area: apps/supabase — Edge Functions, lint tooling
severity: low
source: "Phase 252 (observed while fixing account-access in 252-02; the errors predate the phase)"
files:
  - apps/supabase/supabase/functions/account-access/index.ts
  - package.json
resolves_phase: null
tags: [supabase, edge-functions, tooling, lint]
keywords: [eslint, lint-check, functions, account-access, lint-scope]
triage:
  date: 2026-12-14
  package: "supabase"
  app: "none"
  type: "ci-tooling"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Fix the 3 errors, then bring the functions tree into lint:check so it stays clean"
---

# account-access has ESLint errors that no gate sees

## Problem

Running ESLint directly on `apps/supabase/supabase/functions/account-access/index.ts` reports 3 errors. They were present before phase 252 (at `bbf217057`). `yarn lint:check` exits 0 anyway, because none of its parts (`turbo run lint`, `eslint tests`, the typechecks and the `assert:*` scripts) lints `apps/supabase/supabase/functions/`; `deno check` typechecks the tree but applies no lint rules.

## What to do

1. Fix the three errors, keeping the conformance test's pins (`flowConformance.test.ts`) green.
2. Bring the functions tree into a lint that `yarn lint:check` runs (the `@openvaa/supabase` workspace's `lint` script, or `deno lint` from `supabase/functions/` as the Deno typecheck spike recommends for that tree), so it stays clean. Check the other functions for errors the new scope would surface first.
