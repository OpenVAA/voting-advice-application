---
phase: 207-portrait-caching-and-election-scale-load
plan: 14
subsystem: deployment-docs
tags: [load-06, gap-closure, supabase-auth, rate-limits, docs, terraform]
status: complete
requires: ["207-10"]
provides:
  - "infra/envs/example/supabase/terraform.tfvars: the comment above auth_rate_limits names rate_limit_token_refresh (password sign-in, session refresh) and rate_limit_verify (bank sign-in, mailed links), one budget per server address, and the sizing rule 5 × (peak sign-ins a minute × 2 + the first hour's sessions / 60) per 5 minutes with the fixed burst of 30; the seven values stay the module's defaults"
  - "the hosted-settings page: the **Sizing the sign-in limit.** paragraph after the settings table, with the rule, staging's 600 and the apply-and-read-back route; no Value cell changes"
  - "the authentication page's Known residuals item: the token limit (token_refresh locally, rate_limit_token_refresh hosted), the email sign-in's shared budget as measured on staging, and rate_limit_verify for the bank sign-in and the mailed links; bold lead word for word unchanged"
  - "the pre-launch auth todo: ## Measured in phase 207 (2026-12-09), routing the verify budget and the Sb-Forwarded-For finding to phase 210; nothing closed"
affects: ["210 (210-06 reads the todo and finds the authentication item by its bold lead)"]
key-files:
  created: []
  modified:
    - infra/envs/example/supabase/terraform.tfvars
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
    - .planning/todos/pending/2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md
tech-stack:
  added: []
  patterns:
    - "a hosted limit's sizing rule lives beside the defaults table, while the table keeps the module's defaults that hosted-settings-reference.test.ts compares"
key-decisions:
  - "The Sb-Forwarded-For finding was confirmed against the platform's rate-limit page (markdown copy, read 2026-12-09) before it was written into the todo, with the added fact that publishable and legacy keys are not supported and the frontend server's client uses the publishable key"
requirements-completed: []  # LOAD-06 stays Pending: session 2 (207-12) is what can satisfy it
coverage:
  - id: D1
    description: "The example root and the hosted-settings page name rate_limit_token_refresh, give the sizing rule and staging's 600, and keep every default"
    requirement: LOAD-06
    verification:
      - kind: unit
        ref: "yarn vitest run --config infra/vitest.config.ts hosted-settings-reference (22 passed) + Task 1 <verify> chain (TASK1_VERIFY_OK)"
        status: pass
    human_judgment: false
  - id: D2
    description: "The authentication residual names the token and verify limits; the pre-launch todo routes the verify budget and Sb-Forwarded-For to phase 210"
    requirement: LOAD-06
    verification:
      - kind: other
        ref: "Task 2 <verify> chain (TASK2_VERIFY_OK)"
        status: pass
    human_judgment: false
duration: about 10 min
completed: 2026-12-09
actuals:
  tokens: 4300
  tasks: 2
  commits: 2
plan_head_before: 8f6c1fcc1ea8cd16d53ba1e18905c77dc4dc7e7b
plan_head_after: 8390321b8a4e861e71664cbe91182ff6de84f9fb
---

# Phase 207 Plan 14: The token limit in the docs, the example root and the pre-launch todo Summary

**The example Supabase root and the hosted-settings page now give the sign-in limit's real key (`rate_limit_token_refresh`), its per-5-minute sizing rule and staging's 600; the authentication residual names the token and verify limits with the staging measurement; and phase 210's pre-launch todo carries the verify budget and the `Sb-Forwarded-For` finding.**

## Performance

- **Duration:** about 10 min (timer recorded 2026-12-09T12:50:11Z after the context reads; last code commit 12:53Z)
- **Tasks:** 2 of 2
- **Files modified:** 4

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 (tracer) | The sizing rule from the example root to the hosted-settings page | `4c0707e04` | `infra/envs/example/supabase/terraform.tfvars`, `apps/docs/.../deployment/hosted-settings/+page.md` |
| 2 | The authentication residual and the pre-launch todo | `8390321b8` | `apps/docs/.../backend/authentication/+page.md`, `.planning/todos/pending/2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md` |

## Task 1

- **Example root.** The comment above `auth_rate_limits` is now two comment lines. The first names
  `rate_limit_token_refresh` for the password sign-in and the session refresh and `rate_limit_verify` for the bank
  sign-in and the mailed links, all from the deployment's own server addresses, one budget per address. The second gives
  the rule, 5 × (peak sign-ins a minute × 2 + the first hour's sessions / 60) per 5 minutes, explains the × 2 and the
  second term, and says the burst of 30 is fixed by the auth service. The stale "sizes the sign-in (rate_limit_otp)"
  wording is gone (0 matches). No value changed. The comment carries no phase or plan narrative.
- **Hosted-settings page.** One paragraph, `**Sizing the sign-in limit.**`, between the table and `## Parity classes`:
  the table's values are the module's defaults; the two keys and what spends them from the frontend server's address; a
  root's own values in `auth_rate_limits`; the rule; staging's `600` (for 50 sign-ins a minute and 1,000 first-hour
  sessions); applied by a plan and an apply and read back as [How to verify](#how-to-verify) describes (rehype-slug
  gives the heading its anchor). No backticked token is probe-shaped, and no Value cell changed.
- **Tracer gate.** The full `<verify>` chain ran before the commit and again after it: `TASK1_VERIFY_OK` both times.

## Task 2

- **Authentication page.** In the item whose bold lead is "The code sign-in spends one sign-in budget for the whole
  deployment, and whether that is a risk is still to be checked." (unchanged), the second sentence now names the token
  limit (`[auth.rate_limit] token_refresh`, 150 in five minutes with bursts of 30 in `config.toml`;
  `rate_limit_token_refresh` hosted), which session refreshes also spend. "likely shares" became "shares", followed by
  the staging measurement (every candidate's sign-in against the one frontend task's address, refusals were the auth
  service's `Request rate limit reached`) and a sentence on `rate_limit_verify` (`token_verifications` locally) for the
  bank sign-in and the mailed links. The rest of the item, and the next item's "the auth service's sign-in budget of
  the item above", are unchanged.
- **Pre-launch todo.** Appended `## Measured in phase 207 (2026-12-09)` with five bullets: the token limit as the key
  (the remedy is a higher `rate_limit_token_refresh`), the email half settled for staging with session 1's evidence path
  (the code-sign-in half not measured), staging's 600 with the burst still 30 so the check's 31 quick wrong sign-ins
  still reach the limit, the verify budget (30 per 5 min, about 6 a minute after a burst of 30; 207-10-C), and the
  `Sb-Forwarded-For` header. Earlier text is unchanged; the todo stays in `todos/pending/`; nothing is closed.

## Checks

| Check | Result |
|---|---|
| Task 1 `<verify>` chain | `TASK1_VERIFY_OK`, before and after the commit |
| `yarn vitest run --config infra/vitest.config.ts hosted-settings-reference` | 22 passed |
| `yarn test:unit:infra` | 28 files, 967 passed, 0 failed |
| `terraform fmt -check -recursive -diff infra` | exit 0 |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn assert:hosted-settings-parity` | exit 0 |
| Task 2 `<verify>` chain | `TASK2_VERIFY_OK` |
| acceptance greps | example `sizes the sign-in (rate_limit_otp)` 0; `^#.*rate_limit_token_refresh` ≥ 1; the seven values' fingerprint holds; residual item `token_refresh` ≥ 1, `rate_limit_verify` ≥ 1, `sign_in_sign_ups` 0; bold lead whole-sentence match; todo section, `Sb-Forwarded-For`, `rate_limit_verify` present |
| prettier on both docs pages and the todo | clean |
| `git status --porcelain -- apps/frontend apps/supabase packages tests infra` after the last commit | empty; only the `apps/docs` residue that is not this phase's remains |

**E2E.** No run, by the plan: no Playwright project drives the docs site or `infra/envs/`. Project deltas +0 against
`206-full` (1018) and `209-full-2` (973); titles unchanged; no served change.

## Deviations from Plan

None that changed scope. One addition:

- **The `Sb-Forwarded-For` bullet was checked against its source.** The planning record held no citation for it, so the
  platform's rate-limit page (its public markdown copy, `https://supabase.com/docs/guides/auth/rate-limits.md`) was read.
  It confirms the header, the secret-key condition and that forwarding must be enabled per project. The bullet adds the
  page's statement that publishable and legacy keys are not supported, and that the frontend server's client
  (`apps/frontend/src/lib/supabase/server.ts`) uses the publishable key today, which phase 210 needs for its decision.

## Requirements

`LOAD-06` stays Pending, as after 207-10 and 207-11: session 2 (plan 207-12) is what can satisfy it.
`requirements.mark-complete LOAD-06` was run by the executor's state step and marked it complete; that write to
`REQUIREMENTS.md` was reverted before the metadata commit, so the file is unchanged by this plan.

## Operator decisions

None added. The plan applies 207-10-B (defaults stay; only the docs state the rule) and 207-10-C (verify not raised;
routed to phase 210).

## Threat register

- **T-207-44 (mitigate):** the rule is the formula of `207-10-auth-key.md`; `hosted-settings-reference` passes, so the
  table's defaults stand; the example's seven values are unchanged.
- **T-207-45 (transfer):** the verify budget and its figures are in phase 210's pre-launch todo.
- **T-207-SC:** no package installed.

## Notes for later plans

- **210-06** finds the authentication item by its unchanged bold lead. When phase 210 settles the budget question, the
  item's sentence on `GOTRUE_RATE_LIMIT_HEADER` should be revised against the `Sb-Forwarded-For` finding in the todo.
- **207-12 (session 2)** is unaffected: this plan changed no script and no staging value.

## Self-Check: PASSED

- FOUND: `infra/envs/example/supabase/terraform.tfvars`, the hosted-settings page, the authentication page, the todo
- FOUND: `4c0707e04`, `8390321b8` (ancestors of HEAD)
- `git rev-list --count 8f6c1fcc1..HEAD` = 2 at SUMMARY time
