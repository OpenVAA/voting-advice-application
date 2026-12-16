---
created: 2026-11-30T00:00:00.000Z
title: New majors outside the phase-169 hold table, tsup 9, glob 14, paraglide-js 3, jsdom 31, mdsvex 1, changelog-github 2
area: tooling
severity: minor
milestone: next
source: phase 190.1 research Open Question 3 (resolved out of scope); successor to 2026-11-28-immediate-dependency-bump-supabase-cli-3.md
supersedes: []
files:
  - .yarnrc.yml (catalog `tsup: ^8.5.1`)
  - package.json (`glob ^13.0.6`, `@changesets/changelog-github ^1.0.1`)
  - apps/docs/package.json (`glob ^13.0.6`, `mdsvex ^0.12.6`)
  - apps/frontend/package.json (`@inlang/paraglide-js ^2.15.0`, `jsdom ^30.1.1`)
tags: [tooling, frontend, docs, improvement]
keywords: [dependency-bump, age-rule, major-version, tsup, glob, paraglide, jsdom, mdsvex, changesets]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "repo"
  app: "none"
  type: "tech-debt"
  size: L
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "All age-eligible by now; paraglide-js 3 is the risky one (i18n runtime)"
---

## Problem

Phase 190.1 took every release held since phase 169 (decision D-01) but not the new majors that appeared after that
hold table was written; its research resolved them out of scope (Open Question 3). Each needs the age rule
(`npmMinimalAgeGate: 7d`; a new major's x.0.0 at least 30 days old) and its own changelog read.

Clear dates re-read from the npm registry on 2026-12-01T09:05Z (`npm view <pkg> time --json`; the x.0.0 publish time
plus 30 days):

| Package | Current | New major | x.0.0 published | Clears the 30-day rule | Newest stable in the major (2026-12-01) |
|---------|---------|-----------|-----------------|------------------------|------------------------------------------|
| `tsup` | ^8.5.1 (catalog) | 9 | 2026-10-14T13:47Z | 2026-11-13T13:47Z (clear) | 9.0.0 |
| `glob` | ^13.0.6 | 14 | 2026-10-27T21:32Z | 2026-11-26T21:32Z (clear) | 14.0.7 (2026-11-29, clears 7 days on 2026-12-06) |
| `@inlang/paraglide-js` | ^2.15.0 | 3 | 2026-11-03T01:35Z | 2026-12-03T01:35Z | 3.2.2 |
| `jsdom` | ^30.1.1 | 31 | 2026-11-05T12:15Z | 2026-12-05T12:15Z | 31.0.1 |
| `mdsvex` | ^0.12.6 | 1 | 2026-11-19T08:10Z | 2026-12-19T08:10Z | 1.1.0 |
| `@changesets/changelog-github` | ^1.0.1 | 2 | 2026-11-27T18:23Z | 2026-12-27T18:23Z | 2.0.0 |

`@types/node` 26 (x.0.0 2026-06-19) is held by policy: the type package follows the Node runtime floor, 24.x.

## Solution

A dependency plan on or after 2026-12-27 (or one per package as each clears), run as phase 169 and 190.1 ran theirs:
probe each with the age rule, read the changelog, bump, and run build, typecheck, unit, the docs `check` and the E2E
projects whose code each package serves. `@inlang/paraglide-js` 3 touches every localised string and needs the voter
and contestant projects; `mdsvex` 1 the docs site; `jsdom` 31 the frontend unit tests; `tsup` 9 every package build.
