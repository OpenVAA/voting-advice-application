---
created: 2026-11-28T00:00:00.000Z
title: Dependency bump now, Supabase CLI 3.x and the [inbucket] → [local_smtp] config first
area: tooling
severity: major
milestone: current
files:
  - .yarnrc.yml
  - apps/supabase/supabase/config.toml
  - apps/supabase/package.json
  - package.json
supersedes:
  - 2026-10-03-age-held-majors-recheck.md
completed: 2026-12-01
status: completed
---

## Problem

The operator wants an immediate dependency pass. Every `yarn db:*` command currently prints:

```
WARN: config section [inbucket] is deprecated. Please use [local_smtp] instead.
Stopped services: [supabase_pooler_openvaa-local]
A new version of Supabase CLI is available: v3.4.0 (currently installed v2.118.0)
We recommend updating regularly for new features and bug fixes
```

- **Supabase CLI.** The catalog pins `supabase: ^2.118.0` in `.yarnrc.yml`; 3.4.0 is out, a new major. A CLI major that removes `[inbucket]` would break `supabase start`, and so `yarn dev`, the unit gate and every E2E run.
- **`[inbucket]` is deprecated.** `apps/supabase/supabase/config.toml` still has the `[inbucket]` section: port 54324, SMTP 54325, POP3 54326. It must become `[local_smtp]` with the same ports. Also check every reader of those ports and of `INBUCKET_URL`: the E2E mail helpers, `e2e-run.sh`, the docs, and `MAILPIT_URL`, which `db:status` already prints.
- **"Stopped services: [supabase_pooler_openvaa-local]"** is expected, because `[db.pooler] enabled = false`. Check whether CLI 3.x still prints it. If it does, either quiet it or record it as expected in the developer docs.
- **The held releases from phase 169** (folded in from `2026-10-03-age-held-majors-recheck.md`). Every release held under the age rule (7 days for a patch, 30 days for a new major's x.0.0) cleared its date between 2026-10-04 and 10-31. Re-probe them all and take them in this pass.

## Solution

A dependency-bump phase in the current milestone, run the way phase 169 was:

1. Probe for the latest safe versions under the age rule (`npmMinimalAgeGate: 7d`; a new major also needs its x.0.0 to be at least 30 days old), with no open high+ advisory. Supabase CLI 3.x is subject to the same rule.
2. Read the Supabase CLI 3.x changelog before bumping: config schema changes, the `db lint`, `db reset`, `functions serve` and `status -o env` output, and `[edge_runtime]` and key handling. The publishable and secret key work of phase 189.1.2 depends on the CLI's `status` keys.
3. Move `[inbucket]` to `[local_smtp]` and update every reader.
4. Gates: build, typecheck, `yarn test:unit`, pgTAP, `yarn db:lint:sql`, `deno check`, the assert gates, and one full E2E run judged against the last full run.

Related todos:

- `2026-10-03-age-held-majors-recheck.md` (superseded by this one; its hold table is the starting list)
- `2026-08-28-edge-runtime-secrets-local-wiring.md`
- `2026-11-28-next-milestone-docker-free-local-supabase.md`
- `2026-10-03-supabase-config-inbucket-section-deprecated.md` (closed as a duplicate of this one)
- `done/2026-06-07-supabase-email-link-not-pointing-to-localhost-in-local-dev.md` (closed; touches the same mail section of `config.toml`)

## Resolution (2026-12-01, phase 190.1, workstream deployment)

Closed by phase 190.1 (decision D-01). Plan 01 moved the local CLI to 2.122.1 and `[inbucket]` to `[local_smtp]`
with the same ports, every reader on `MAILPIT_URL` (`.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-01-local-smtp.md`). Plan 10 took Supabase CLI 3.3.0 in
the catalog, the six `setup-cli` pins and the cloud setup, added v3's `--yes` to every hosted-mutating call and
recorded "Stopped services: …" as expected in the developer docs (`.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-10-cli3.md`). Plans 08 and 09 took the
phase-169 holds and the advisories' dependents under the age rule, and plan 13 took SvelteKit 3
(`.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-08-lockfile.md`, `190.1-09-held-releases.md`, `190.1-13-kit3.md`). The full E2E run is plan 14's
(`.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-14-closing-e2e.md`). Left over: the `enable_signup` deprecation under CLI 3 and the `-infra` worktree's
move, in `2026-12-01-supabase-cli-3-follow-ups.md`; the new majors outside the hold table, in
`2026-11-30-new-majors-outside-the-169-hold-table.md`.
