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
