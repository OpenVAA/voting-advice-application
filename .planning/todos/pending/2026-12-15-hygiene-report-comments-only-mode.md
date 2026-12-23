---
created: 2026-12-15
title: "Give hygiene-grep-report.sh a comments-only mode, or a classified residue column, so the ship gate agrees with rule 3"
area: agent tooling (ship-review-stack skill)
severity: minor
source: "phase 255 CONTEXT D-22 (RESEARCH question 3), filed by plan 255-10"
files:
  - .claude/skills/ship-review-stack/sources/hygiene-grep-report.sh
  - scripts/lib/comment-spans.mjs
  - scripts/report-planning-refs.mjs
resolves_phase: null
tags: [tooling, comment-hygiene, skills]
keywords: [hygiene-grep-report, assert-clean, comments-only, residue, ship-review-stack]
triage:
  date: 2026-12-15
  package: "none"
  app: "none"
  type: "ci-tooling"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "An edit to .claude/, which phase 255 kept exempt"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

# A comments-only mode for the skill's hygiene report

## The disagreement

CLAUDE.md § Comment Hygiene names `hygiene-grep-report.sh --assert-clean` (`Skill("ship-review-stack")`) as the gate on the reference forms. The script runs a raw `git grep` over `apps/ packages/ tests/ infra/`, so it counts more than comments: string literals, test titles, pgTAP descriptions, error messages and Markdown documentation.

After phase 255 swept every comment occurrence, rule 3 (`yarn report:planning-refs`) and the phase's census both report 0 in comments. `--assert-clean` still **exits 1 with 8 gate rows failing**. Its residue at `255-final`'s tip, classified in `255-10-SUMMARY.md`:

| Row | occ | of which |
|---|---|---|
| phase-ref | 32 | 24 `see phase N` survivors; bare 8 = 2 non-comment + 6 Markdown |
| spike-ref | 18 | 17 `see spike N` survivors; bare 1 non-comment |
| decision-id-bare | 52 | 51 non-comment, 1 Markdown |
| section-anchor | 171 | 2 non-comment, 169 Markdown |
| planning-path | 10 | 5 non-comment, 5 Markdown |
| task-id | 108 | 2 allowlisted `UTF-16`, 96 non-comment, 10 Markdown |
| decision-id-alpha | 1 | 1 non-comment |
| phase-plan-id | 13 | 10 non-comment, 3 Markdown |

Changing strings or titles would change test identities, and Markdown is documentation (phase 255 CONTEXT D-02). So this gate cannot go green by sweeping. It only goes green by measuring what the rule is about.

## What closing this looks like

Either:
1. a `--comments-only` mode that classifies each hit with `scripts/lib/comment-spans.mjs`, plus the hash-family opener rule and TOML as `#`, as rule 3 does, and gates on comment hits only; or
2. keep the raw counts and add a classified residue column (comment, allowlisted, non-comment, Markdown), with `--assert-clean` failing only on the comment column.

Prove it on a planted comment reference (exit 1) and a planted string (exit 0). Then update CLAUDE.md § Comment Hygiene and the skill's text to say which mode is the gate.
