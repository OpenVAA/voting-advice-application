---
created: 2026-12-09
title: "C.20: the served column walk did not show the election name's fallback, and served sv on one of two fetches"
area: frontend
severity: minor
tags: [queued-v2.19, frontend, i18n, staging, default-locale]
keywords: [c.20, projects.default_locale, column-walk, election-name-fallback, memo, phase-202]
source: "Phase 207 plan 207-09 session 1, step 10 (evidence/207-09-session-1.md § Phase 202's served column walk); row C.20 of 206-13-carry.md"
files:
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
  - .planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/evidence/202-05-column-walk.md
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "all"
  type: "i18n"
  type2: "bug"
  size: S
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Possible caching/inconsistency of served default locale; diagnose"
---

# C.20: the served column walk did not show the election name's fallback, and served sv on one of two fetches

## Problem

Session 1's step 10 walked `projects.default_locale` on staging from en to fi, then sv, then back to en, with a
temporary election named `{fi: Kokeiluvaali FI, sv: Provval SV}`. The record shows the following:

```
WALK_fi_DEFAULT_LOCALE_SERVED=2
WALK_fi_EN_SHOWS_NAME=0
WALK_fi_DISAGREEMENT_LINES=1
WALK_sv_DEFAULT_LOCALE_SERVED=1
WALK_sv_EN_SHOWS_NAME=0
WALK_sv_DISAGREEMENT_LINES=1
WALK_en_DEFAULT_LOCALE_SERVED=2
WALK_en_DISAGREEMENT_LINES=0
```

What it means:

- **As expected.** The served `defaultLocale` followed the column, and the disagreement lines are as expected.
- **Open: the name.** Row C.20 expects "an election name's fallback follow[s] the column", and `/en/` never showed the
  temporary election's name.
- **Open: the sv fetch.** For sv, one of two fetches still served the old value 65 s after the change, against a 60 s
  memo.

## Likely causes (UNCONFIRMED)

- **The name check may be the script's.** The script inserts the election without making it visible to voters, and
  greps the HTML of `/en/`. 202-05's checklist said "readable by anon (set `open_for_voters` if needed)" and "if not a
  plain HTML substring, read `/__data.json`".
- **The sv fetch may be timing.** The memo's age may be counted from its last refresh rather than from the column
  change.

## To close

1. Fix the walk's name check first: make the election visible, and read `/en/__data.json`.
2. Re-walk locally, or at the next staging sitting.
3. If the name still does not follow, or sv is served stale after the memo's lifetime, open a fix against Phase 202's
   follower.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
