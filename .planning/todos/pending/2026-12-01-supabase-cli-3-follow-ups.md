---
created: 2026-12-01T00:00:00.000Z
title: Supabase CLI 3 follow-ups, the enable_signup deprecation and the -infra worktree's move to CLI 3
area: tooling / supabase
severity: major
milestone: current
source: phase 190.1 plan 10 (deferred-items.md of that phase) and plan 14's close
files:
  - apps/supabase/supabase/config.toml
  - scripts/assert-auth-signup-closed.mjs
  - apps/supabase/README.md
tags: [supabase, tooling, security]
keywords: [supabase-cli-3, enable_signup, local_smtp, infra-worktree, shared-stack, deprecation]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "supabase"
  app: "none"
  type: "tech-debt"
  type2: "ci-tooling"
  size: S
  prod_risk: M
  user_visible: no
  needs_decision: no
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "[auth.email] keys seem renamed to enabled already; check remaining worktree item"
---

## Problem

Phase 190.1 moved this branch's local stack to Supabase CLI 3.3.0 and `[inbucket]` to `[local_smtp]`. Two things are
left.

1. **`enable_signup` is deprecated.** CLI 3.3.0 prints, on every command that loads `config.toml`,
   `WARN: auth.email.enable_signup is deprecated and will be removed in v4, use auth.email.enabled instead.` and the
   same for `auth.sms.enable_signup`. The keys keep their meaning in v3 (190.1-10-cli3.md, `STACK_START_V3_STDERR`).
   Rename both to `enabled` together with every reader that pins the key by name: `scripts/assert-auth-signup-closed.mjs`
   (its `[auth.email] enable_signup = true` requirement and its fixtures), `apps/supabase/README.md`, the
   authentication and email pages of the docs site, the `database` skill, and the staging root README's hosted-settings
   row. The assertion is a security guard; the rename is its own change, proven red first.
2. **The `-infra` worktree still runs CLI 2 and `[inbucket]`.** It shares this local stack (same `project_id`, same
   ports). Before it next starts the shared stack it must take CLI 3 (the catalog's `supabase` 3.3.0), `[local_smtp]`
   in its `config.toml`, and `yarn install`. A CLI 2 start against a stack CLI 3 left, or the reverse, is not a
   supported state; CLI 3.0.0 removed the `[inbucket]` section (190.1-10-cli3.md, `V3_FINDING`).

## Solution

1. A small plan for the rename, with `assert-auth-signup-closed.mjs` red on the old key first.
2. In `-infra`: merge or rebase onto the commits of phase 190.1 plans 01 and 10, run `yarn install`, then
   `yarn db:stop && yarn db:start` and check the edge runtime is Up, before any E2E or `db:*` run there.

## Part 1 resolved (2026-12-02, phase 190.1.1)

Plan 190.1.1-02 renamed `[auth.email] enable_signup` and `[auth.sms] enable_signup` to `enabled` in
`apps/supabase/supabase/config.toml` (values unchanged; the top-level `[auth] enable_signup = false`, which CLI 3 does
not deprecate, stays). `supabase status` now prints no deprecation warning (2 before, 0 after).

- `scripts/assert-auth-signup-closed.mjs` requires `[auth.email] enabled = true`. It was seen red twice before green:
  on the real file still holding the old key, and on the renamed file with `[auth] enable_signup = true` planted
  (reverted before the commit). Its self-test grew from 22 to 24 cases.
- The hosted-settings parity guard compares the renamed local keys with the unchanged hosted `external_email_enabled`
  and `external_phone_enabled`; `infra/modules/supabase/hosted-settings.json` is unchanged. A deprecated key written
  back beside `enabled` fails as an unclassified live key.
- `apps/supabase/README.md` and the authentication docs page name `[auth.email] enabled`. The email page, the
  `database` skill, the staging root README row and the hosted-settings page name only the top-level key and were
  left as they are.
- The running local auth container reads the renamed keys at the next stack start.

Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-02-cli3-rename.md`.

Part 2 (the `-infra` worktree's move to CLI 3) stays open, so this todo stays in `pending/`.

## Part 2 still open (2026-12-02, phase 190.1.1 plans 13 and 28, decision D-A4)

Nothing in `-infra` was changed. Read again at this phase's close: its HEAD is `ed42fd906` and is contained in this branch,
and its working tree holds the same two uncommitted planning files. `A4_VERDICT=items-listed`: the one item not on this
branch is session bookkeeping of 2026-11-25 in its root `.planning/STATE.md`; discarding it loses no fact, and that choice is
the `-infra` session's. Part 2's steps under Solution are what is left. `-infra` should take this branch's tip, which renames
the two keys as well, before it next starts the shared stack.

Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-13-plan-variable-and-infra-worktree.md`.
