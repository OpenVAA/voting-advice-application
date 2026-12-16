---
created: 2026-12-02T00:00:00.000Z
title: The infra-validate glob reaches only infra/envs/<env>/<root>/, but its comment promises any later root
area: ci / infra
severity: minor
milestone: current
source: 183-REVIEW.md IN-23, triaged in phase 190.1.1
files:
  - .github/workflows/main.yaml
  - infra/scripts/terraform-checks.sh
tags: [ci, terraform, guard]
keywords: [infra-validate, glob, required-roots, terraform-checks]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "ci"
  app: "none"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Fix the comment or the glob; also count only dirs with .tf"
resolves_phase: 251
---

## Problem

The comment above the `infra-validate` job in `.github/workflows/main.yaml` says "The roots are found by glob, so a
root added later is validated without an edit here". The loop in `infra/scripts/terraform-checks.sh`
(`for root in infra/bootstrap infra/envs/*/*/`) reaches exactly that depth: a root at `infra/envs/prod/eu/aws` or
outside `envs/` is never validated, and `REQUIRED_ROOTS` does not name it. A matched directory that holds no `.tf`
file (a docs-only directory, say) also passes `init` and `validate` and is counted as validated.

Measured on 2026-12-02 (phase 190.1.1 plan 06). The script's own header already states the depth ("every
infra/envs/<env>/<root>"); the workflow comment does not. The workflow was another plan's file in that phase and was
not edited.

## Fix

Either reword the workflow comment to state the depth limit, or discover roots as the directories outside
`infra/modules/` that hold a `.tf` file with a `terraform { backend ... }` block (or a tracked `.terraform.lock.hcl`),
and make the validate loop skip, or fail on, a matched directory with no `.tf` file. Prove the second part red first
with a fixture directory that holds no `.tf` file.

## Resolution (phase 251, plan 05)

The second fix. Commit `dd2191acb`: `validate` in `infra/scripts/terraform-checks.sh` discovers its roots as the
directories under `infra/` outside `infra/modules/` that hold a `.tf` file, at any depth, skipping `.terraform/`
caches (`find`, `dirname`, `LC_ALL=C sort -u`; no `-printf` or `mapfile`, so macOS bash 3.2 and BSD find run it).
`require_reached` and `REQUIRED_ROOTS` are unchanged. The main.yaml infra-validate comment now says what the
discovery reaches. `plan-examples`, `test-modules` and `test-bootstrap` are unchanged.

- Red then green: the harness now writes a `main.tf` into each root and module, and two new `validate` cases, a root at
  `infra/envs/prod/eu/aws` and a `.tf`-less `infra/envs/staging/docs`, failed before the script change (2 failed /
  25 passed) and pass after it (27 / 27; the infra suite 1046 / 1046).
- On this tree, against a stub `terraform`, it validates the same 8 roots as before.
- Live check for the first CI run (added at the phase close, 2026-12-13): `infra-validate` is green, and its validate
  step lists the same 8 roots (`validated 8 roots`) that the stub run found here.
