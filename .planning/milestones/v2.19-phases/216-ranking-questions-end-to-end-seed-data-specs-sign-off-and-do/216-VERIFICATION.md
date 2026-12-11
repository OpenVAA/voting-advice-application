---
phase: 216-ranking-questions-end-to-end-seed-data-specs-sign-off-and-do
verified: 2026-12-11T11:30:00Z
status: human_needed
score: 4/5 roadmap success criteria verified; SC4 (INPUT-05's VoiceOver walk) needs the operator
overrides_applied: 1
operator_ruling: "2026-12-11 — operator closed Phase 216 with the VoiceOver walk (SC4, INPUT-05) deferred to a follow-up that automates it; INPUT-05 stays unchecked until then"
human_verification:
  - test: "The VoiceOver walk on macOS Safari and iOS Safari, and the touch checks, of 216-VOICEOVER-WALK.md"
    expected: "Every step reads as scripted; each finding is fixed and pinned by a component test, an E2E assertion or a scan, and its step re-walked"
    why_human: "Real screen-reader speech, perceived focus and real-device touch cannot be observed from the cloud session"
---

# Phase 216: Ranking Questions End to End — Verification Report

**Phase Goal:** Ranking questions are part of the data every developer and every test run sees, both apps are proven end to end on them, and the input is signed off for accessibility and documented.
**Verified:** 2026-12-11
**Status:** human_needed. Four of the five criteria are verified. The fifth, SC4, the VoiceOver walk, is the operator's by the roadmap and is not claimed.
**Re-verification:** One pass after the first. The first pass found no gap besides SC4. The re-verification re-read every cited file and run directory at `0cab2ec7a` and confirmed the counts below. The last code commit is `eaf39b63a` (the last review fix). The closing full run `216-full` is at `9f2e4b948`, which differs from it only by `.planning/` files.

The verifier role was carried out in the executing session (the Agent tool is unavailable here), goal-backward against the roadmap's five criteria.

## Goal-backward reading

For the goal to hold, four things must be true:

- **Seen.** Both datasets carry the type, valid answers included, so every developer and every run meets it.
- **Proven.** Each app's real flow is driven on it, and the tests fail when the feature is broken.
- **Signed off.** The machine-checkable half of accessibility (axe, locales) holds on every ranking surface. The human half is scripted for the operator.
- **Documented.** Publishers, developers and agents can read what the type is and how it matches.

## Success criteria

### SC1: Both datasets carry opinion and info rankings, partial and complete, with valid generated answers; every base-dataset project green, updated red first (DEV-01): VERIFIED

- **Base dataset** (`packages/dev-seed/src/templates/e2e/base.ts`):
  - base-9 (`test-e2e-base-qu-opin-base-9-ranking`) is an opinion partial ranking (min 2, max 3, 4 choices), added in 213.
  - `test-e2e-base-qu-info-ranking` is an info complete ranking (3 choices, no bounds). Every candidate with the default info answers answers it `['c', 'a', 'b']`.
  - Unit test: `packages/dev-seed/tests/templates/base.test.ts`, "ranking questions", 3 tests, red at the plan base.
- **Demo** (`default.ts`, `defaults/questions-override.ts`):
  - seed_q_026: opinion, 5 choices, max 3.
  - seed_q_027: opinion, 4 choices, complete.
  - seed_q_028: info, 4 choices, complete, in the new info category.
  - `yarn db:reset-with-data` exited 0, and the query in 216-01-SUMMARY shows 327 array answers on each.
  - The answers are valid: the database's validation accepted every row (it refuses an invalid ranking), and the integration test `default-template.integration.test.ts` passed 3/3.
- **Red first:** `216-01-voter-journey-red` failed only at the 14 → 15 info-item count.
- **All base-dataset projects green:** `216-full` passed 1027/1027.

### SC2: A candidate ranks, reorders, saves and finds a ranking on return; a voter answers one, sees its effect on the results and the comparison; each new test red first (DEV-02): VERIFIED

- **Candidate:** contestant-journey step 13.6 (`tests/tests/specs/contestant/contestant-journey.spec.ts`) covers the info ranking by keyboard:
  - Save is blocked until the ranking is complete.
  - Move up reorders.
  - Start over empties the ranking with focus on the pool.
  - The ranking is saved, and reads C, A, B after a reload.
  - Step 21 reads both rankings in the preview. The opinion ranking's rank, change and clear on the questions pages is held by steps 18.x from 213/214.
  - Red under three separate local mutations: `216-02-contestant-red`, `-red-opinions`, `-red-profile`.
- **Voter:** voter-journey `ranking matching` re-ranks base-9 to D, C, and both polar scores drop with their order kept. POLAR_MAX's comparison table shows A, B beside D, C with no shared rank. Restoring A, B restores the first scores exactly.
  - Red under a local change that dropped rankings from the voter's matching: `216-02-voter-red`, failing at "lower than before".
- **Green:** `216-02-*` targeted runs and `216-full`.

### SC3: The scan family reaches the ranking input on both apps' question pages and the displays on an entity's page, with no violation and no raw key; every string in seven locales (INPUT-05, machine half): VERIFIED

- **New scans,** each in light and dark:
  - `a11y-smoke`: `voter-question-ranking` (base-9, one ranked, the pool) and `voter-detail-drawer-opinions` (the comparison table).
  - `contestant-a11y-scan`: `cand-question-ranking` (base-9, A and B stored) and `cand-preview-opinions` (the candidate's RankingDisplay).
- **Displays the existing scans already reach:** the info ranking's RankingDisplay now renders on the surfaces `voter-detail-drawer` (info tab) and `cand-preview` (info tab) already scan.
- **The scans gate:** each new entry was seen red under a local violation and failed by rule. Runs: `216-04-a11y-red`, `216-04-red-a11y-smoke` and `216-04-red-contestant-a11y-scan`.
- **Green:** `216-04-a11y-green-r2` (26/26), `216-04-cand-green` (55/55) and `216-full`.
- **Raw keys:** the raw-key gate is part of every scan (`assertAxeScan`).
- **Wiring guard:** 0 violations.
- **Locales:** 216-04-SUMMARY holds the 29-key × 7-locale table generated from the catalogues, with none missing. `translations.test.ts` passed 645/645.

### SC4: VoiceOver on macOS and iOS, walked, recorded, findings fixed and pinned (INPUT-05, human half): HUMAN NEEDED

Not walked. `216-VOICEOVER-WALK.md` gives the operator:

- the seeded instances (the demo, and the base dataset on the suite's project);
- 15 macOS, 8 iOS and 6 touch steps, with the expected speech and focus;
- an empty results table;
- the rule that each finding is fixed, pinned and re-walked.

INPUT-05 stays unchecked in REQUIREMENTS.md, with a partial note. No artifact of the phase records the walk as done.

### SC5: Docs site, skills and matching README describe the type, its pairwise encoding, partial rankings and the compressed top-k range with its weight remedy (DEV-03): VERIFIED

- **Docs site:**
  - features: preference order for opinion and info questions, no longer "to be added".
  - questions page: "Ranking questions".
  - matching page: "Ranking questions", with the encoding, Kendall/Fagin, worked examples, the range table (0.400 …) and the `questionWeights` remedy, which notes that the application sets none; plus the Borda count for parties.
  - data-import page: the row and the answer of a ranking question.
- **Matching README:** "## Ranking questions", with the coordinate table and the compressed range.
- **Skills:** data, matching and algorithm-reference.
- **Checks:** `validate:links` 0 findings, `format:check` 0. The review checked the docs' numbers by hand: 1/6, 1, 0.5/6 and 2/n.

## Plan must-haves

| Plan | Must-haves | Status | Evidence |
|------|------------|--------|----------|
| 216-01 | seed rows, demo plan, journey pins, visual baselines, targeted runs | met | 216-01-SUMMARY (14 projects +0; visual check 8/8 in the pinned container) |
| 216-02 | voter ranking-matching test, contestant 13.6 and 21, red controls, targeted runs | met | 216-02-SUMMARY |
| 216-03 | four docs pages, README, two skills, links, format | met | 216-03-SUMMARY |
| 216-04 | four scan entries red then green, wiring, locale inventory, walk script, requirements, closing run | met; the VoiceOver walk itself is open by design | 216-04-SUMMARY |

## Code review

216-REVIEW.md found 0 critical, 1 warning and 5 info findings. All six are fixed, one commit each (216-REVIEW-FIX.md). The gates after the fixes are all green: build, unit, lint, format, the a11y wiring guard, `assert:e2e-coverage-tags`, `assert:comment-hygiene`, `assert:test-keys-scope` and `typecheck:tests`.

## E2E evidence

| Run | Commit | Exit | Result |
|-----|--------|------|--------|
| 216-full | 9f2e4b948 | 0 | 1027/1027. Not void, 0 failed, flaky, skipped or did-not-run. 58.5 min. |

Expected 1027 = 215-full's 1018 + 0 + 1 + 0 + 8, equal to the gate-suite listing at that head. The deltas per project are a11y-smoke 20 → 24, contestant-a11y-scan 41 → 45 and voter-journey 2 → 3. No other project changed. `216-full` is the new last full run on record.

## Gaps

None besides SC4, which is the operator's by the roadmap.

## Human verification required

1. The VoiceOver and touch walk of `216-VOICEOVER-WALK.md`, on macOS Safari and iOS Safari. Fix every finding at its source, pin it by a test or a scan, and re-walk its step. Only then is INPUT-05 checked, and the phase can be completed.
