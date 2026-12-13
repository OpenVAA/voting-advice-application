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
