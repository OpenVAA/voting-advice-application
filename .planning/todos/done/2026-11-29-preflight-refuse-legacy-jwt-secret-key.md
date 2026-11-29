---
created: 2026-11-29T00:00:00.000Z
title: Refuse a legacy service-role JWT in SUPABASE_SECRET_KEY before an E2E run
area: testing
severity: minor
files:
  - scripts/assert-env-names-current.mjs
  - tests/scripts/e2e-run.sh
  - apps/supabase/supabase/functions/_shared/apiKeyResolution.ts
---

## Problem

After review fix WR-04 (88f5e9ae4), `privilegedKeyList` lists the legacy `SUPABASE_SERVICE_ROLE_KEY` only when the secret dictionary gives no key. A local `.env` whose `SUPABASE_SECRET_KEY` still holds the legacy service-role JWT therefore has every completion witness dropped by `account-access`.

On 2026-11-29 the nuorten-2027 downstream's full run went red in 21 tests, all with `awaitLinkWitness ... read neither sent nor not-sent`. The cause is only found by reading the error, many minutes into the run.

## Solution

Fail fast, naming the variable and never the value:
- Extend `scripts/assert-env-names-current.mjs`, or the E2E wrapper's preflight, to refuse a JWT-shaped (`eyJ…`) `SUPABASE_SECRET_KEY`. Name the remedy: the `SECRET_KEY` line of `supabase status`.
- Add tests: a JWT value refused, an `sb_secret_` value accepted, and an unset value handled as today.

## Resolved

Fixed in 27a691549: `scripts/assert-env-names-current.mjs` refuses a JWT-shaped `SUPABASE_SECRET_KEY`; `envNamesCurrent.test.ts` covers JWT (plain, quoted, exported), `sb_secret_`, empty and placeholder values. Scripts suite 264/264.
