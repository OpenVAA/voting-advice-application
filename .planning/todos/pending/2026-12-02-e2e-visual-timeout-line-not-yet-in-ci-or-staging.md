---
created: 2026-12-02T00:00:00.000Z
title: The e2e-visual timeout line of 6728e22bc is not yet in a CI run, nor on deploy/staging
area: ci
severity: minor
milestone: current
source: phase 190.1.1 plan 28 (STAGING_TREE_MATCHES=no, accepted by the orchestrator)
files:
  - .github/workflows/main.yaml
tags: [ci, infra]
keywords: [e2e-visual, timeout-minutes, deploy-staging, ci-evidence]
triage:
  date: 2026-12-13
  package: "ci"
  app: "-"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "Closes on its own with the next main.yaml run and the next deploy/staging push; nothing to build"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## Problem

After the phase's CI evidence run (46956838305, 13 of 13 jobs, on `87005c9b1`) and its deploy (`2f43993ef`, run 46953335171),
`6728e22bc` raised `e2e-visual`'s `timeout-minutes` in `main.yaml` from 10 to 15, with its comment. The job had taken 9 min 6 s,
and the rule beside the line gives 15.

- The repository gates, `lint:workflows` and the infra workflow tests passed locally. No CI run has used the line.
- `git diff --name-only 2f43993ef 6728e22bc -- . ':!.planning'` names `.github/workflows/main.yaml` alone. A deploy runs neither
  that file nor the job, so what staging serves equals the closing tree. The orchestrator accepted the difference on 2026-12-02
  and did not redeploy.

## Done when

- The next `main.yaml` run, on any channel, shows `e2e-visual` green with the 15-minute limit.
- The next push to `deploy/staging` carries the line.

Neither needs a run or a deploy of its own.

## Note (phase 251, 2026-12-13)

The line is unchanged in main.yaml at this phase's tip: `e2e-visual` carries `timeout-minutes: 15` with its comment.
No CI run was triggered from this workstream, so no run has used it yet. The todo closes when the next main.yaml run
shows `e2e-visual` green under the 15-minute limit and the next push to `deploy/staging` carries the line.

The same first run is also the live check of plan 07's `--no-restore` on this job's wrapper run (and on e2e-tests'
consent-free run): the run's `restore.txt` reads `restore: skipped (--no-restore)`, the wrapper exits 0 rather than 9,
and "Stop Supabase" then stops the stack (noted at the phase close, 2026-12-13).
