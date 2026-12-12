---
phase: 208-admin-candidate-management
plan: 03
subsystem: edge-functions
tags: [supabase, edge-functions, deno, terraform, admin, identity-mask]
requires: []
provides:
  - functions/_shared/callerAuthority.ts (moved from send-email)
  - functions/_shared/signInLink.ts and mailTemplates.ts (moved from account-access, with LINK_APPS / LinkApp)
  - functions/_shared/identityMask.ts (resolveIdentityMask, DEFAULT_IDENTITY_MASK)
  - IDENTITY_MATCH_MASK function secret from identity_provider.identity_match_mask
  - contestant-admin/contract.ts (parseContestantAdminRequest, CONTESTANT_ADMIN_OPERATIONS, refusals, result shapes, PAGE_SIZE)
affects: [208-06, 208-08]
tech-stack:
  added: []
  patterns:
    - "Strict request parser: { ok: true, request } | { ok: false, error: 'bad-request' }, optional fields with a MALFORMED marker"
    - "Never-throwing env spec resolution, field by field over a frozen default"
key-files:
  created:
    - apps/supabase/supabase/functions/_shared/identityMask.ts
    - apps/supabase/supabase/functions/_shared/identityMask.test.ts
    - apps/supabase/supabase/functions/contestant-admin/contract.ts
    - apps/supabase/supabase/functions/contestant-admin/contract.test.ts
  modified:
    - apps/supabase/supabase/functions/_shared/callerAuthority.ts (+ test, moved)
    - apps/supabase/supabase/functions/_shared/signInLink.ts (+ test, moved)
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts (+ test, moved)
    - apps/supabase/supabase/functions/account-access/{index,linkIssue,addressConfirmation,contract}.ts and two tests
    - apps/supabase/supabase/functions/send-email/{index,flowConformance.test}.ts
    - apps/supabase/supabase/functions/.env.example
    - apps/frontend/src/lib/server/auth/mailedLink.test.ts
    - infra/modules/supabase/{variables,function-secrets}.tf, tests/settings.tftest.hcl
    - infra/envs/{example,staging,scratch}/supabase/variables.tf
    - instance/README.md, apps/docs/.../backend/email/+page.md, .github/trufflehog-exclude-paths.txt
    - .claude/skills/database/SKILL.md, openvaa-review lenses server.md and cross-cutting.md, spike-findings deno-edge-typecheck.md
decisions:
  - "Mask config: env IDENTITY_MATCH_MASK (optional JSON object, plain Deno.env.get, never requireEnv) over DEFAULT_IDENTITY_MASK {keepStart: 7, keepEnd: 1, mask: '***'}; Terraform attribute identity_provider.identity_match_mask, sent as the secret only when set"
  - "No per-provider mask default in identity-callback/claimConfig.ts: both shipped providers key on the opaque sub, and contestant-admin would have to import across function directories"
  - "private.mask_identity_value is the only renderer; identityMask.ts only resolves the spec, bounding it the same way the SQL does (floor, clamp 0..64, mask of at most 16 characters counted in code points, an empty mask kept as SQL keeps it)"
  - "LINK_APPS / LinkApp moved into _shared/signInLink.ts so _shared imports nothing from a function directory; account-access/contract.ts re-exports both"
  - "contestant-admin wire: snake_case body keys (project_id, entity_type, entity_id, user_id, invitation_id, email, query, page, locale, filters {account_state, confirmed, election_id, constituency_id}); every operation carries entity_type; a present-but-malformed optional field refuses the whole body"
  - "Answer envelope typed in the contract: { ok: true, result } | { ok: false, refused } with ContestantAdminResults per operation, and fixed errors bad-request 400, unauthenticated 401, forbidden 403, method-not-allowed 405, internal 500"
metrics:
  duration: "~35 min"
  completed: 2026-12-02
  tasks: 3
  files: 33
---

# Phase 208 Plan 03: Edge foundation for contestant-admin Summary

This plan lays the Edge foundation for the admin contestant function. `callerAuthority`, `signInLink` and `mailTemplates` now live in `functions/_shared/`, and `account-access` and `send-email` behave as before. The identifier mask is configurable per deployment through `IDENTITY_MATCH_MASK`, which comes from Terraform's `identity_provider.identity_match_mask`, and a bad value never throws. The new `contestant-admin/contract.ts` parses all six operations into typed requests or the fixed `bad-request` refusal.

## What was built

- **Task 1, the module move (`3a4e14cc4`):**
  - The three modules and their tests were moved with `git mv`.
  - Imports were rewritten to `../_shared/…`. This covers `account-access` (index, linkIssue, addressConfirmation and their tests) and `send-email/index.ts`.
  - The pin in `send-email/flowConformance.test.ts` now expects `'../_shared/callerAuthority.ts'`.
  - Paths were updated in `mailedLink.test.ts`, `instance/README.md`, the docs email page and four skill files. The `lenses/server.md` path list names `_shared/` once, with `callerAuthority.ts`.
  - The trufflehog exclusion moved to `^apps/supabase/supabase/functions/_shared/signInLink\.test\.ts$`. It is still an exact path and the list still has 6 entries. Both comment passages name the file's current path; the second says the run measured it at line 37, when the file lived in the account-access function directory.
  - `callerAuthority.ts`'s header now describes the module as shared.
  - `.claude/skills/*/sources/**` is untouched.
- **Task 2, the identifier mask (RED `463b0c6c4`, GREEN `12e4f7058`):**
  - `resolveIdentityMask(envValue)` and the frozen `DEFAULT_IDENTITY_MASK`.
  - `.env.example` has an optional `IDENTITY_MATCH_MASK=` with a comment.
  - In the Terraform module, `identity_match_mask = optional(string)` was added. A validation requires it to be null or a JSON object (`can(keys(jsondecode(...)))`).
  - `local.identity_match_mask` adds `IDENTITY_MATCH_MASK` to both the names list and the secrets list only when it is set.
  - Two `settings.tftest.hcl` runs were added: the secret is sent exactly once with the attribute's value and is named in `managed_function_secret_names`, and a non-object value fails on the variable. The existing `identity_provider_set` run already shows the secret is absent when the attribute is unset (its exact name list still holds), and so does `identity_provider_null…`.
  - The three env roots declare the attribute in their types and descriptions.
- **Task 3, the contract (RED `6500b6a84`, GREEN `b9fde29bc`):**
  - Covered by 94 contract tests.
  - `PAGE_SIZE = 50`, `MAX_PAGE = 10000`, `QUERY_MAX_LENGTH = 200`, `EMAIL_MAX_LENGTH = 254`.
  - Result types follow plan 04's SQL shapes: the list page, the account summary, reveal `{ value }`, the address change `{ email, noticeFailed }`, send-link `{ mail }` and copy-link `{ mail, link }`.

## Commands run

- `yarn workspace @openvaa/supabase test:unit`: green after each task. The final run had 38 files and 1484 tests, against 36/1367 at the start.
- `(cd apps/supabase/supabase/functions && yarn deno check .)`: exit 0. A planted type error gave exit 1, so the check is live.
- `(cd apps/frontend && npx svelte-kit sync && yarn vitest run src/lib/server/auth/mailedLink.test.ts)`: 75/75.
- `yarn assert:edge-env-defaults`, `assert:env-names-current`, `assert:edge-function-env`, `assert:env-pair-registry`, `assert:hosted-settings-parity`: all exit 0.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0. It reported warnings only, none in touched files.
- The comment-hygiene grep over `git diff 86a795f0d -- apps infra`: nothing.
- The old-path grep `git grep -nE "account-access/(signInLink|mailTemplates)|send-email/callerAuthority" -- . ':!.planning' ':!.claude/skills/*/sources/**'`: nothing.
- `git diff 86a795f0d -- .claude/skills/spike-findings-voting-advice-application-gsd/sources identity-callback/claimConfig.ts`: empty.
- `terraform test` was **not run**: Terraform is not installed here, so the `.tftest.hcl` runs execute in CI. Locally the Terraform change was checked only with `assert:hosted-settings-parity` and by reading it.

E2E: none, as decided. Plan 06's covering `perm-closed-project` run is the browser proof for the module move. Before that run starts, plan 06 records that `git log --oneline b9fde29bc..HEAD -- apps/supabase/supabase/functions/_shared apps/supabase/supabase/functions/account-access apps/supabase/supabase/functions/send-email` lists only 06's commits. This plan's last code commit is `b9fde29bc`. Its E2E test-count delta is 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `LINK_APPS` / `LinkApp` moved with `signInLink.ts`**
- **Found during:** Task 1
- **Issue:** `signInLink.ts` imported `type { LinkApp }` from `account-access/contract.ts`. If only the import path had been rewritten, `_shared/` would import from a function directory, which the `_shared` rule forbids, and `contestant-admin` would depend on `account-access`.
- **Fix:** The constant and the type are now defined in `_shared/signInLink.ts`, and `account-access/contract.ts` imports and re-exports both. `contract.LINK_APPS` and `isLinkApp` are unchanged, and the account-access contract test still passes.
- **Commit:** 3a4e14cc4

**2. [Rule 3] `npx deno check .` → `yarn deno check .`**
- In this box `npx deno` resolves a different deno binary, which fails with "Could not find a matching package for 'npm:nodemailer@10.6.1' in the node_modules directory", before and after the change.
- The workspace's pinned deno (2.9.6, the `typecheck` script's binary) checks the tree clean.

**3. [Rule 2] Two Terraform runs, not one**
- In addition to the "sent when set" run, a `expect_failures` run proves the new validation refuses a non-object value.
- "Absent when unset" is already asserted by the existing `identity_provider_set` exact-name list, so it is not repeated.

### Notes

- The address rule is a little stricter than "one `@`": both sides must be non-empty and the address must contain no whitespace.
- `page` must be a JSON integer. A string `"2"` is refused.
- When `filters` is present it must be an object. Inside it, a null filter is treated as absent.

## Hand-offs

- **Downstream** (`deploy-nuortenvaalikone`, `infra/envs/nuorten-2027`) declares its own `identity_provider` variable type. To set a mask it adds `identity_match_mask = optional(string)` itself. Nothing downstream was edited here.
- **Plan 06** reads the env with plain `Deno.env.get('IDENTITY_MATCH_MASK')` passed to `resolveIdentityMask`, and must not use `requireEnv`. It answers in the envelope typed in `contract.ts`.

## Known Stubs

None. The contract's result types describe answers that plan 06 produces.

## Threat Flags

None. Every surface is in the register:
- T-208-11: clamping and field fallback, mirrored by the SQL.
- T-208-12: a closed operation set, uuid, email, locale and length checks, and a page size never taken from the request.
- T-208-13: path-only moves with the unit and flow-conformance tests unchanged.
- T-208-13b: the exact-path exclusion moved with its file.

## Self-Check: PASSED

- Created files exist: `_shared/identityMask.ts`, `_shared/identityMask.test.ts`, `contestant-admin/contract.ts` and `contestant-admin/contract.test.ts`, and the three moved modules are in `_shared/`.
- Commits 3a4e14cc4, 463b0c6c4, 12e4f7058, 6500b6a84 and b9fde29bc are present in `git log`.
