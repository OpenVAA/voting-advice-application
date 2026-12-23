---
title: Forward-port relevant changes from Luxembourg + Danish VAA forks back into upstream
priority: medium
created: 2026-05-10
context: Captured at v2.8 milestone close. The Luxembourg and Danish VAA deployments have evolved with field-driven fixes and feature additions that have not yet been folded back into the upstream OpenVAA tree. Identify the deltas, classify them, and merge what's generally useful.
tags: [frontend, improvement]
keywords: [forks, luxembourg, danish, forward-port, upstream]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "repo"
  app: "all"
  type: "feature"
  type2: "tech-debt"
  size: XL
  prod_risk: M
  user_visible: yes
  needs_decision: yes
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "The Luxembourg and DUF branches are inventoried and ported; three deferred items and the other deploy branches remain"
---

# Incorporate changes from Luxembourg and Danish VAAs

The Luxembourg and Danish VAA deployments are downstream forks (or
heavily configured deployments) of OpenVAA that have accumulated
deployment-specific fixes and customizations during their respective
election cycles. Some of those changes are general-purpose improvements
that should land upstream; others are deployment-specific and should
stay downstream.

## Goal

Inventory the deltas between each downstream fork and upstream HEAD,
classify each delta, and merge or reject explicitly.

## Approach

1. **Inventory** — for each fork:
   - Identify the fork point (commit hash on upstream main at the time
     the fork branched).
   - Run `git diff upstream-fork-point..fork-HEAD` to enumerate the
     full delta.
   - Bucket the delta by file/feature: bug fixes, UX polish,
     deployment configuration, brand-specific assets, accessibility
     improvements, locale additions, etc.
2. **Classify each delta:**
   - **Forward-port** — generally useful; cherry-pick into upstream
     with author attribution preserved.
   - **Skip** — deployment-specific; leave in fork only.
   - **Land in adapter / config layer** — generally useful but should
     land via the configuration system (StaticSettings,
     appCustomization) rather than as code changes.
3. **Apply** — open one PR per logical group. Rebase against current
   HEAD; the v2.8 hygiene work likely reshuffled some files the forks
   touched.
4. **Communicate** — let the fork maintainers know what landed so they
   can drop their local-only carries.

## Why this matters now

Upstream has just shipped v2.8 (frontend hygiene + alliance card). Any
divergence in the fork repos that touches the same files has become
harder to merge over time. Now is a good moment — between v2.8 and the
v2.9 E2E coverage workstream — to reconcile.

## Files of interest

- TBD per fork — populate during the inventory step.
- Likely candidates: `apps/frontend/src/lib/i18n/`,
  `apps/frontend/src/lib/components/`, candidate-app routes,
  identity-provider config.

## Cross-references

- `.planning/milestones/v2.8-MILESTONE-AUDIT.md` — origin of this todo.

## Features known to be on the deploy branches (2026-11-28)

Remote branches to inventory include `deploy-luxemburg-vaa-2025`, `deploy-duf-vaa-2025`, `deploy-duf-vaa-2026`, `feat-improvements-from-duf-vaa-2026` and the other `deploy-*` branches. Known features to import: voter-set statement weights and live top results while answering (on `deploy-luxemburg-vaa-2025`; done, see below).

## Status (2026-12-23)

The Luxembourg, DUF 2025, DUF 2026 and `feat-improvements-from-duf-vaa-2026` branches are inventoried, row by row, in `.planning/workstreams/voter-production/research/FEATURES.md`; the ids below are its rows. Nothing was cherry-picked: the forks stand on the Strapi and Svelte 4 code, so each feature was written anew, as a setting where a deployment may not want it.

Done by the small-ports phase (227):

- L12: `matching.distanceMetric`, Manhattan or Euclidean
- D9: `elections.fewNominationsWarning`, a warning for an election with few candidates or parties
- D10: elections without nominations cannot be selected, and the only one with nominations is selected by itself
- D11: `questions.showQuestionNumber`, the overall question number
- F4: `questions.showArgumentsInBasicInfo`, the pros and cons in the basic info

Done by other phases of the same milestone: L1, L2 and L23 (weights, live results, arrow keys that do not submit), L3 to L5 (test conditions, tracking id, events), L10 (front page steps, skipping the intro), L11 and F8 (trimmed About page, no election date), D7 and D8 (video and image heroes), F9 (partner logos).

Remaining:

- L8 (hide menu items and front-page links) and L9 (hide the text search of the results), deferred
- D12 (the Contestant App says when the next questions concern another election) and F7 (Admin App tools), handed to those apps' work
- the inventory of the other `deploy-*` branches, among them kisam (right-to-left, Arabic and Somali), jyy, vyy, tampere-nuva and nuortenvaalikone
