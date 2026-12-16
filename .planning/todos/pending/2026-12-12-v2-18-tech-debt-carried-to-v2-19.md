---
created: 2026-12-12
title: "v2.18 tech debt with no todo of its own, carried to v2.19"
area: planning
severity: minor
milestone: v2.19
tags: [queued-v2.19, tech-debt, v2.18-close]
source: ".planning/workstreams/contestant-production/v2.18-MILESTONE-AUDIT.md (tech_debt)"
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "contestant+admin"
  type: "tech-debt"
  type2: "test"
  size: M
  prod_risk: M
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Mixed items: autosave entity, act-as browser test, lost click, error-report params, hygiene"
---

# v2.18 tech debt with no todo of its own, carried to v2.19

Queued for milestone v2.19, the first production release of Akita, by the operator on 2026-12-12. The audit's
other tech-debt items have their own todos, tagged `queued-v2.19`.

## Items

- **205, W3:** the autosave's coalesced rerun may not carry the entity of the stage it ran at. The 207-03 saver
  binding looks like the fix; confirm it against the 205 advisory.
- **208.1:** organization act-as is covered by pgTAP `70-act-as` only; it has no browser test.
- **209:** `bulkPlan.ts` comments cite `D-NN` decision ids (comment hygiene).
- **209:** the lost click in `admin-account-flows` has no root cause and nothing scheduled.
- **204:** client error reports' page-path frames can carry route parameters.
- **206:** the I18N-10 waiver record lacks the reviewers' roles and any review of the 22 fi/sv files changed after
  the export at `18be0dbeb`.
- **206:** the screen readers, browsers and versions used at the walk were not recorded.
- **Bookkeeping:** most v2.18 SUMMARY.md files have no `requirements-completed` frontmatter; I18N-10 and A11Y-13
  stay unticked though waived.
