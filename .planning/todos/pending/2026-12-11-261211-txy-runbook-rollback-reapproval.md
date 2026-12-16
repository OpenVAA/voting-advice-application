---
created: 2026-12-11
title: "Re-approve the launch runbook's changed rollback commands, and decide the zsh comment fix"
area: deployment
severity: major
requirement: OPS-04
tags: [queued-v2.19, deployment, runbook, rollback, approval, launch]
keywords: [ops-04, wr-07, reapproval, cmd-hash, zsh, interactive-comments, nuorten-2027]
source: "Quick task 261211-txy (phase-210 advisory WR-07)"
files:
  - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
  - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md
  - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/deferred-items.md
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "docs"
  app: "none"
  type: "docs"
  type2: "ci-tooling"
  size: XS
  prod_risk: H
  user_visible: no
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Operator approval blocks launch-day rollback readiness"
---

# Re-approve the launch runbook's changed rollback commands

## Problem

Quick task 261211-txy split the runbook's rollback into three blocks that test their own preconditions (WR-07).
That changed the page's command extract: `CMD_HASH_WR07=3b31bc93a95e1de8cf9c926313d6776cee8bee13361f2e922391d80991b101cb`,
where the operator approved `3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420` on 2026-12-11.
The changed commands have **not** been re-approved (`REAPPROVAL=required` in the command-changes sheet).

Separately, a pre-existing defect: pasted into a default interactive zsh (`INTERACTIVE_COMMENTS` off, the macOS
default shell), the trailing comments on the `CLUSTER=`/`SERVICE=` lines and the apostrophe in "The earlier
image's digest" break the rollback. It fails closed (no plan, no apply) but cannot complete and prints no `STOP:`.

## Solution

1. Choose the zsh fix: drop or move the in-block comments, or add `setopt interactivecomments` as a first step for
   zsh users. Consider probing the runbook's other sections' in-block comments too.
2. Show the operator the command diff in `261211-txy-command-changes.md` (plus any zsh fix), and record their
   re-approval in their own words with date and HEAD, as in phase 210's `evidence/210-10-reapproval.md`.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
