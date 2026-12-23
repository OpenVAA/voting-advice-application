---
created: 2026-12-02T00:00:00.000Z
title: Review the database, openvaa-pr, openvaa-review and ship-review-stack skills against the commits that outdated them
area: docs / skills
severity: minor
milestone: current
source: phase 190.1.1 plans 27 and 28
files:
  - .claude/skills/database/SKILL.md
  - .claude/skills/openvaa-pr/SKILL.md
  - .claude/skills/openvaa-review/SKILL.md
  - .claude/skills/ship-review-stack/SKILL.md
tags: [docs, ci, skills]
keywords: [skill-drift, audit-skill-drift, targets]
triage:
  date: 2026-12-13
  package: "skills"
  app: "-"
  type: "docs"
  type2: "tech-debt"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "audit-skill-drift.sh exits 1; review the four skills against the listed commits"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## Problem

`.claude/scripts/audit-skill-drift.sh` exits 1 on this branch. Measured 2026-12-02 at `6728e22bc`:

| Skill | Commits to its targets since its last change | What they are |
|---|---|---|
| `database` | 5 (`apps/supabase/`) | `fddd6fa41`, `c4fe6cd8f`, `7cacde636`, `d69501f37`, `e974b5897`: the provider switches named `enabled`, migration 00008, `check-seed.sql`'s local keys, the README |
| `openvaa-pr` | 48 (`.agents` 1, `tests/scripts` 6, `apps/docs/src/routes` 41) | since 2026-11-28 |
| `openvaa-review` | 1 (`tests/scripts`) | `1f45afcc8`, the `grep -q` under `pipefail` fix in `e2e-run.sh` |
| `ship-review-stack` | 2 (`.agents`, `.claude/scripts`) | `f97c66f65` (checklist rules) and `76cdc842c` (the skill link guard) |

CI does not show it: an evidence branch is one commit, so `skill-drift-check` compares nothing there and passes (evidence
`190.1.1-27-ci-evidence.md`, `SKILL_DRIFT_LOCAL_HISTORY_EXIT=1`, `SKILL_DRIFT_ON_PUSH_COMMIT_EXIT=0`).

## Solution

1. Read each skill against its commits and correct what is no longer true. `database` first: its five commits
   change the provider switches, a trigger function and the seed check.
2. The operator holds uncommitted edits under `.claude/skills/openvaa-review/` and in `.claude/skills/README.md`. Wait for them
   to be committed before `openvaa-review` is touched; committing them resets its baseline.
3. Never narrow a `targets:` list to clear the report. The gate's own sensitivity is a separate todo,
   `2026-08-28-153-skill-drift-gate-trigger-sensitivity`.
