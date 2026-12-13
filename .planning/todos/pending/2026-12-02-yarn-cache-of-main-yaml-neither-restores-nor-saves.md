---
created: 2026-12-02T00:00:00.000Z
title: The Yarn cache of main.yaml's seven installing jobs neither restores nor saves
area: ci
severity: minor
milestone: current
source: phase 190.1.1 plan 27 (D-C1 fixed deploy.yml only)
files:
  - .github/workflows/main.yaml
  - .github/workflows/docs.yml
  - .github/workflows/release.yml
  - .github/workflows/deploy.yml
tags: [ci, improvement]
keywords: [setup-yarn-action, actions-cache, yarn-install, retry]
triage:
  date: 2026-12-13
  package: "ci"
  app: "-"
  type: "ci-tooling"
  type2: "perf"
  size: S
  prod_risk: M
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Port deploy.yml Yarn steps (composite action) to main.yaml, docs.yml, release.yml; saves ~30 s a job and a reset-connection failure mode"
---

## Problem

Seven jobs of `main.yaml` set Yarn up with `threeal/setup-yarn-action@v2`. In CI run 46956838305 each logged "Failed to restore:
Cache service responded with 400" and a failed save, so each installs without a cache, about 30 s a job. No job failed over it,
but one reset connection during the fetch fails a job: that is how deploy run 45601966922 went red (phase 189.1.1).

The action's cache client is `@actions/cache` ^3.2.4. Phase 190.1.1 plan 09 replaced it in `deploy.yml` (`16ce2f3b6`) with Yarn
from Corepack, `actions/cache` v6.1.0 pinned by commit, and an immutable install tried three times. The staging deploys then
restored the cache (`YARN_CACHE_RESTORE_OBSERVED=yes`). `docs.yml` and `release.yml` use the old action too; their logs were not
read.

## Solution

Take the same Yarn steps into `main.yaml`'s seven jobs, `docs.yml` and `release.yml`, preferably as one composite action that
`deploy.yml` shares, with the rule `yarn-install` of `infra/scripts/deploy-workflow.test.ts` as the model for a guard. Observe a
restore hit in a `main.yaml` run through the `ci-evidence/**` channel, at the next phase's end.
