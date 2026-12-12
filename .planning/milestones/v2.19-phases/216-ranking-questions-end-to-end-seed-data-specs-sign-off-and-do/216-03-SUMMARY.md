---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
plan: 03
subsystem: docs, skills
tags: [docs, matching, ranking, skills]
requires:
  - "Phases 211–215: the type, its matching, the input, the displays and the Borda party rankings"
provides:
  - "about/features: preference order among the opinion and the info question types, no longer 'to be added'"
  - "publishers-guide questions page: '#### Ranking questions' (complete and partial rankings, Remove and Start over, opinion or info, the side-by-side comparison)"
  - "publishers-guide matching page: '### Ranking questions' (pairwise encoding, Kendall tau / Fagin K^(1/2), a worked example, the compressed range table, the weight remedy, no per-question weights set by the application) and the Borda paragraph for parties"
  - "data-import page: the row and the answer of a ranking question"
  - "packages/matching/README.md: RankedPreferenceQuestion in Features, '## Ranking questions' with the coordinate table and the compressed range"
  - "Skills: data (bounds, validity, ensureValue, formatAnswer), matching (encoding, Neutral coordinate, identities, compressed range, remedy), algorithm-reference"
key-files:
  modified:
    - "apps/docs/src/routes/(content)/about/features/+page.md"
    - "apps/docs/src/routes/(content)/publishers-guide/preparing/the-statements-or-questions-posed/+page.md"
    - "apps/docs/src/routes/(content)/publishers-guide/preparing/matching/+page.md"
    - "apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md"
    - packages/matching/README.md
    - .claude/skills/data/SKILL.md
    - .claude/skills/matching/SKILL.md
    - .claude/skills/matching/algorithm-reference.md
decisions:
  - "216-03: the compressed-range numbers are those of research/MATCHING.md § 3.5 (n=5: 0.400/0.700/0.900; n=10: 0.200/0.378/0.533; k=1 is 2/n); the remedy is stated as questionWeights of about n/2, with the statement that the application sets no per-question weights"
  - "216-03: written in a separate worktree while 216-02's targeted runs held the main tree, then cherry-picked onto the branch (no E2E run reads docs)"
metrics:
  completed: 2026-12-11
  tasks: 2
requirements-completed: [DEV-03]
---

# Phase 216 Plan 03: Ranking questions in the docs and the skills — Summary

A publisher reading the docs site can now find what a ranking question is, how it is configured and imported, and how it is matched. The matching page also covers the compressed range of a top-k ranking and its weight remedy. The matching README and the data and matching skills state the same, for developers and agents.

## Commits

| Commit | What |
|--------|------|
| c3224e42f | docs: the four docs pages, the matching README, the two skills and the algorithm reference |
| 5b8138975 | docs: the README's coordinate table in Prettier's layout (`format:check` found it) |

## Acceptance

| Check | Result |
|-------|--------|
| `grep -ci "preference order (to be added"` features | 0 |
| `grep -c "Kendall"` matching page | 1 |
| `grep -c "0.400"` matching page | 1 |
| `grep -c "preferenceOrder"` data-import page | 1 |
| `.planning` / `Phase 21x` in the touched docs | none |
| `grep -c "## Ranking questions"` matching README | 1 |
| `grep -ci "compressed"` algorithm-reference | 1 |
| `grep -c "questionWeights"` matching README | 2 |
| `requiresCompleteRanking` in the data skill | present |
| `yarn workspace @openvaa/docs validate:links` | exit 0, 0 findings |
| `yarn format:check` | exit 0 (after 5b8138975) |

No E2E project reads these files (+0 for every project).

## Deviations

- `format:check` failed on the README's table at first; it was written in a worktree outside the repository, where Prettier ran without the project's config. Fixed in its own commit.

## Self-Check: PASSED
