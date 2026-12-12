# Phase 216: VoiceOver and touch walk of the ranking question

**Status: Not walked. Awaiting the operator.**

This is the human half of INPUT-05. The machine-checkable half is done: route-level axe scans in both themes, and every rendered string in seven locales (see 216-04-SUMMARY.md). A screen reader's actual speech, the focus a person perceives and real-device touch cannot be checked from the cloud session, so they are scripted here. Nothing in the phase records this walk as done. INPUT-05 stays unchecked until the operator has walked it and every finding is closed.

## 1. The seeded instances

Run everything from the repository root on a Mac whose iPhone or iPad is on the same network (for iOS, start the dev server with `--host 0.0.0.0` and open `http://<mac-ip>:5173`).

### Instance A: the demo (voter flow, many candidates)

1. `openvaa-stack-up` (cloud box) or `yarn db:start` (local).
2. `yarn dev:reset-with-data`. This resets the default project, seeds the `default` template and starts the full stack.
3. The demo holds three rankings:
   - `seed_q_026`: opinion, 5 choices, at most 3 ranked (a partial "rank your top 3").
   - `seed_q_027`: opinion, 4 choices, complete.
   - `seed_q_028`: info, 4 choices, complete, in the Background category.
4. Open `http://localhost:5173`, choose an election and a constituency, and answer until you reach the rankings. Then open any candidate from the results for the comparison table (opinions tab) and the info list (Background / info tab).

The demo seeds no candidate sign-in, so the Contestant App is walked on instance B.

### Instance B: the base E2E dataset (Remove, Start over, the Contestant App)

1. `openvaa-stack-up` (or `yarn db:start`).
2. Seed the suite's project: `yarn db:seed --template e2e/base --project-id 00000000-0000-0000-0000-0000000000e2`.
3. Start a dev server on that project: `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0`.
4. Voter app: walk to **Base opinion 9 — Ranking** (4 choices, 2 to 3 ranked: a partial ranking with Remove on each row).
5. Contestant App: `/contestant/login` as the base candidate. The address and password are `TEST_CANDIDATE_EMAIL` and `TEST_PASSWORD` in `tests/tests/utils/testCredentials.ts`; the user is CA-AA-1's editor. Then use:
   - **Profile**, the info question **[qu-info-ranking]**: a complete ranking of three. It offers Start over, not Remove.
   - **Questions**, **[qu-opin-base-9-ranking]**: a partial ranking with Remove.
   - **Preview**: the info tab and the opinions tab, the candidate's own rankings as lists.
6. Saving changes CA-AA-1's stored answers, which the E2E suite reads. Reseed (step 2) before the next E2E run.

## 2. macOS: Safari + VoiceOver

Turn VoiceOver on with Cmd-F5. VO = Control-Option. Use Tab and Shift-Tab between controls, VO-Right and VO-Left to read, VO-Space to press, and VO-Shift-Down and VO-Shift-Up to enter and leave a group or table.

| # | Where | Do | Expected speech or behaviour |
|---|-------|----|------------------------------|
| M1 | Voter, Base opinion 9 (B) | Tab into the input | The group's name (the question) is read. The count sentence is read: "Rank 2 to 3 options." Then "Not yet ranked" and the hint "Choose the options below in your order of preference." |
| M2 | | Tab to the pool's first item | "Rank Rank option A as number 1, button" |
| M3 | | VO-Space | Announced, shortly after focus settles: "Added Rank option A at rank 1 of N. K left to rank." N is the number of ranks asked for and K how many the minimum still needs. Focus goes to the pool row that took the added one's place, else the previous pool row; once the pool is empty, to the added row's Move up. It never falls to the page body. |
| M4 | | Add a second item, then Tab to the ranked rows | Each row's controls read "Move Rank option B up, rank 2 of N, <question>", "Move … down, …" and "Remove Rank option B from the ranking, rank 2 of N, …" |
| M5 | | Press Move up on row 2 | "Moved Rank option B to rank 1 of N." Focus stays on the moved row's Move up, or moves to its Move down when Move up is now disabled (at rank 1). |
| M6 | | Press Remove on a row | "Removed Rank option … from the ranking." Focus goes to the Remove of the row now at that position, else the previous row's Remove, else the first pool row. It never falls to the body. |
| M7 | | Rank 3 (the maximum) | The cap sentence: "You have ranked the most allowed, 3 options. Remove one to rank another." The pool's buttons are no longer offered for adding. |
| M8 | Contestant profile, [qu-info-ranking] (B) | Rank all three | "Ranking complete." Save's blocking reason disappears. |
| M9 | | Press Start over | "Ranking cleared." No ranked row remains, all three are in the pool, and focus is on the pool's first item. |
| M10 | Voter results, a candidate's drawer, opinions tab (A or B) | VO-Shift-Down into the comparison table | The table is named by the question (its caption). Columns: "Rank", the candidate's name, "You". |
| M11 | | VO-Right through a shared row (same choice at the same rank) | The single spanning cell reads "You & <candidate>: <choice>", with the rank as its row header. |
| M12 | | A row whose sides differ | Two cells, each named by its rank and its side ("1, <candidate>, Rank option A", "1, You, Rank option D"). |
| M13 | | The last row, when either side left choices unranked | Row header "Not ranked". Each cell reads "Not ranked: A • B" for its side, or is empty. |
| M14 | A candidate's info tab (A: Background; B: [qu-info-ranking]) | VO through the info ranking | An ordered list ("list, 3 items"). Each item has its number and label. A partial ranking ends with "Not ranked: …". A complete one has no such line. |
| M15 | Contestant preview, opinions tab (B) | VO through base-9 | The candidate's own ranking as an ordered list, and "Not ranked: …" for the two unranked. There is no comparison table. |

## 3. iOS: Safari + VoiceOver

Settings → Accessibility → VoiceOver on. Swipe right or left to move, double-tap to activate, and use the rotor (two-finger twist) for Headings, Form Controls and Tables.

| # | Where | Do | Expected |
|---|-------|----|----------|
| I1 | Voter, Base opinion 9 (B) | Swipe to the input | As M1: the group's name, the count sentence, "Not yet ranked", the hint. |
| I2 | | Double-tap a pool item | As M3: "Added … at rank N of M. K left to rank." The VoiceOver cursor stays inside the input. |
| I3 | | Swipe to a ranked row's Move up and double-tap | As M5: "Moved … to rank N of M." |
| I4 | | Remove | As M6: "Removed … from the ranking." The cursor stays on a control of the input. |
| I5 | | Rank to the cap | As M7: the cap sentence. |
| I6 | Contestant profile (B) | Start over | As M9: "Ranking cleared." The cursor is on the pool's first item. |
| I7 | Drawer, opinions tab | Rotor → Tables, then swipe through the cells | As M10–M13. |
| I8 | Info list, preview | Swipe through | As M14–M15. |

## 4. Touch checks (VoiceOver off; phone, then tablet)

| # | Do | Expected |
|---|----|----------|
| T1 | Drag a ranked row by its handle (the grip at the row's start) | The row follows the finger and drops at the new rank. The page does not scroll while dragging. |
| T2 | Touch a ranked row outside its handle and swipe | The page scrolls. No drag starts. |
| T3 | Tap a pool item | It is ranked last. No drag ghost is left behind. |
| T4 | Swipe vertically starting on a pool item | The page scrolls. Nothing is ranked. |
| T5 | Drag a row inside the voter's drawer or a dialog, if any | The ghost stays inside the dialog and is above it. |
| T6 | Rotate the device mid-ranking | The ranking and focus survive. There is no horizontal page scroll at 320 px wide. |

## 5. Results

Fill in one row per step. Result is Pass, Fail or N/A, and every Fail has a finding.

| Step | Device / OS / browser | Result | Finding |
|------|-----------------------|--------|---------|
| M1 | | | |
| M2 | | | |
| M3 | | | |
| M4 | | | |
| M5 | | | |
| M6 | | | |
| M7 | | | |
| M8 | | | |
| M9 | | | |
| M10 | | | |
| M11 | | | |
| M12 | | | |
| M13 | | | |
| M14 | | | |
| M15 | | | |
| I1 | | | |
| I2 | | | |
| I3 | | | |
| I4 | | | |
| I5 | | | |
| I6 | | | |
| I7 | | | |
| I8 | | | |
| T1 | | | |
| T2 | | | |
| T3 | | | |
| T4 | | | |
| T5 | | | |
| T6 | | | |

## 6. After the walk

- Fix each finding at its source.
- Pin each fix with a test that fails without it: a component test (`apps/frontend/src/lib/components/ranking/*.test.ts`), an E2E assertion (the journeys) or a scan (`a11y-smoke`, `contestant-a11y-scan`).
- Re-walk the step that found it, and record the re-walk in the table.
- Only when every row reads Pass or N/A with a reason may INPUT-05 be checked in REQUIREMENTS.md, by the operator.
