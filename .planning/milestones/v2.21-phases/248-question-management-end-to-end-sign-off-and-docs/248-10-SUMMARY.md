---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 10
subsystem: deployment-templates
tags: [docker-compose, production-build, docs, uat-gap, close-03]
requires: []
provides:
  - "docker-compose.dev.yml: PUBLIC_SUPABASE_URL defaults to http://supabase.localhost:54321; the frontend service maps supabase.localhost to host-gateway"
  - "deploymentTemplates.test.ts: asserts the default and the extra_hosts mapping"
  - "Deployment guide: the compose file's Supabase address, the mapping and the hosts-file fallback"
affects: [248-17]
tech-stack:
  added: []
  patterns:
    - "One local Supabase name for the container and the host browser: *.localhost resolves to loopback in browsers (RFC 6761) and to the host gateway inside the container through extra_hosts"
key-files:
  created: []
  modified:
    - docker-compose.dev.yml
    - scripts/tests/deploymentTemplates.test.ts
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - packages/dev-seed/README.md
decisions:
  - "The compose default is http://supabase.localhost:54321 with extra_hosts supabase.localhost:host-gateway (the configuration the operator's UAT check 5 passed with); an explicit PUBLIC_SUPABASE_URL still wins through the ${VAR:-default} form"
  - "The dev-seed allowed-host list keeps host.docker.internal (it mirrors the seeder's code, which runs on the host); only its parenthetical stops naming compose"
metrics:
  duration: "about 10 min"
  completed: 2026-12-17
  tasks: 2
  files: 4
---

# Phase 248 Plan 10: Compose Supabase address Summary

`docker-compose.dev.yml` now defaults `PUBLIC_SUPABASE_URL` to `http://supabase.localhost:54321` and maps `supabase.localhost` to `host-gateway` in the `frontend` service, so the server in the container and a browser on the host reach the same address with no local workaround (UAT check 5 side finding). The deployment guide explains the default and the hosts-file line a browser that does not resolve `*.localhost` needs.

## What was done

- **Task 1** (`69fabee72`): two assertions in the `docker-compose.dev.yml` describe of `scripts/tests/deploymentTemplates.test.ts` (the exact `PUBLIC_SUPABASE_URL` entry with the new default; an `extra_hosts:` list holding `"supabase.localhost:host-gateway"`), plus one bullet in the suite's header comment. Red: 2 failed, 17 passed. Then the compose default, the `extra_hosts` mapping and a two-line header comment. Green: 19/19.
- **Task 2** (`4735dc8a1`): the guide's sentence under "Testing a production build locally" rewritten (both sides use `http://supabase.localhost:54321` unless `PUBLIC_SUPABASE_URL` says otherwise; `extra_hosts`/`host-gateway` inside the container; browsers resolve `*.localhost` to the own machine; fallback hosts-file line `127.0.0.1 supabase.localhost`). The dev-seed README's `host.docker.internal` bullet reads "(the Docker host)"; the list itself is unchanged.

## Gates

- `yarn workspace @openvaa/repo-gates test:unit deploymentTemplates`: red 2 failed / 17 passed, then 19/19 passed
- `yarn format:check` (root): exit 0
- `yarn prettier --check` on the two docs files: clean
- `yarn workspace @openvaa/docs check`: exit 0, 493 files, 0 errors, 0 warnings
- `yarn workspace @openvaa/docs validate:links`: exit 0, 0 findings
- `git status --porcelain`: empty at start and at end

## E2E

No E2E run, as the plan rules: nothing under `apps/frontend`, `packages/` (code) or `tests/` changes, and no E2E project uses compose or drives a route or helper this change serves. Project test-count deltas against `tests/e2e-runs/248-full`: 0 in every project; no title added, renamed or removed. No `docker build` or `docker compose up` was run.

## Deviations from Plan

None - plan executed exactly as written.

## Open items for 248-17's Human re-check

- Optional: re-run UAT check 5 (`docker compose -f docker-compose.dev.yml up --build`) with no `PUBLIC_SUPABASE_URL` set and confirm the browser on the host signs in and imports without the earlier workaround; finish with `docker builder prune -af`.
- A browser or OS that does not resolve `*.localhost` to loopback needs `127.0.0.1 supabase.localhost` in its hosts file (documented in the guide).

## Known Stubs

None.

## Self-Check: PASSED

Files: the four modified files carry the change (`supabase.localhost:host-gateway` in `docker-compose.dev.yml`, `supabase.localhost` in the guide). Commits: `69fabee72`, `4735dc8a1` are in the history.
