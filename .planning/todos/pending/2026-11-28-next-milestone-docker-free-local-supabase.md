---
created: 2026-11-28T00:00:00.000Z
title: Investigate Docker-free or lighter local Supabase, one instance per session
area: tooling
severity: minor
milestone: next
files:
  - apps/supabase/supabase/config.toml
  - tests/scripts/e2e-run.sh
  - package.json
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "supabase"
  app: "none"
  type: "ci-tooling"
  size: L
  prod_risk: L
  user_visible: no
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "merge with native per-worktree stack spike todo"
---

## Problem

Local development and the E2E wrapper run the full Supabase CLI stack in Docker Desktop. That costs us in four ways:

- **One shared stack.** The -gsd and -infra worktrees use the same project id and ports, so they share a single stack. Parallel sessions have to take turns. An E2E run restarts the stack, which interrupts every other session using it, and a reset in one session destroys a run in flight in another.
- **Disk sinks.** The storage volume and the build cache fill the Docker VM, and a full disk voids E2E runs (ENOSPC).
- **Docker Desktop defects.** Container egress SYN drops, and an edge runtime that does not come back after a host reboot.
- **Weight.** The stack is heavy to start and to keep running.

## Solution

Investigate two directions:

1. **Docker-free Supabase.** Check whether any supported or community path runs the services we use (Postgres with our extensions, Auth/GoTrue, PostgREST, Storage, the Edge Runtime, Inbucket or another mail catcher, Studio optional) natively, with no Docker. Candidates include native binaries or Nix, and PGlite for the database only.
2. **A lighter container runtime, with one instance per session** (the operator's alternative). Use something lighter than Docker Desktop, such as OrbStack, Colima or Podman. Give each parallel session or worktree its own Supabase instance, with its own `project_id` and port block derived per worktree, so sessions never share or restart each other's stack.

For each direction, measure:

- start time, memory and disk use;
- parity with hosted Supabase: the pgTAP suite, `db:lint:sql`, the Edge Functions and the E2E suite all green;
- what changes in `config.toml`, the `FRONTEND_PORT` and port handling, the E2E preflight's project and port checks, `e2e-run.sh`'s restore step, CI, and the developer docs.

Related todos:

- `2026-10-03-dev-host-docker-credential-helper-and-image-reclaim.md`
- `2026-08-26-146-docker-desktop-container-egress-syn-drops.md`
- `2026-08-27-147-full-suite-disk-headroom-falling.md`
- `2026-08-28-edge-runtime-secrets-local-wiring.md`
