---
title: Source-only deploy-commit recipe — `git rm -r --cached .planning` needs `-f` and a status stop
priority: medium
created: 2026-11-30
context: Reported by the "Deploy-nuva setup" peer session on 2026-11-30, after downstream's first green pipeline deploy (nuortenvaalikone run 46415325881, deploy commit a14862d77).
tags: [deployment, infra, docs]
keywords: [source-only-commit, GIT_INDEX_FILE, rm-cached, planning, deploy-evidence, build-push-image]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "none"
  type: "docs"
  type2: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Quick win; README still lacks -f; later check catches it anyway"
---

# Source-only commit recipe silently keeps `.planning`

`infra/envs/staging/aws/README.md` § the source-only commit (step 2) runs, on a temporary index:

    git rm -r --cached --quiet --ignore-unmatch .planning
    echo "s4_rm_planning_exit=$?"

When the working tree's `.planning/` differs from the source commit's, git refuses ("has local
modifications"), and the temporary index keeps `.planning` (5,867 paths downstream). The exit status
is only printed, not acted on. The step 3 `s4_planning_paths` check catches it before the push, and
`build-push-image.sh` refuses a planning-in-tree image anyway, but only after the push.

## Fix

- Use `git rm -r -f --cached --quiet --ignore-unmatch .planning` (index-only, so `-f` touches no file).
- Stop on a non-zero `s4_rm_planning_exit` rather than only printing it.
- Apply the same change everywhere the recipe is quoted: phase 190's `190-14-PLAN.md` Task 1 and its
  `evidence/190-14-pipeline.md` recipe line (`HANDOFF.md` already says `-f`), plus the CI-evidence
  memory record of the recipe.
