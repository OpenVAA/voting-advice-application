# Phase 274: operator round

**Phase:** 274 Multi-Tenant Sign-off, Upgrade Proof and Docs (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-21, with the plans, by a planning subagent of the main session (no discuss-phase; `274-CONTEXT.md` is in assumptions style).
**How to answer:** tick one box per item. The ★ box is the recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless it says **stop**.

Plan 274-01's first task reads this file and records the answers under "Answers applied" at its end. It stops and hands back only when a non-★ box marked **stop** is ticked. For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

**Already answered by the operator on 2026-12-21 (S1, S2, S5, S6):** recorded below as ticked; they are locked, not open.
**Answered at ★ and still revisable (S3, S4, S7, S8):** ticked at ★; the operator may tick another box before the named plan runs.

**Hard to reverse, and therefore stop items wherever they appear:** a rebase of the branch (force-push of PR #960, possible renumbering, every gate and the full run again); any hosted migration push or hosted deploy (staging is at `00025`); an edit of `CLAUDE.md` without the operator's word. Every ★ answer is reversible: the phase adds no migration, changes no product source file, and its upgrade proof is undone by `yarn db:reset`.

References: `274-RESEARCH.md` (F1–F14, D1–D6, S1–S8, P1–P14, A1–A9, Q1–Q7), `274-CONTEXT.md` (D-01–D-23). Plans: 01 this round and the SC4 record; 02 the canonical move of the four scratch specs; 03 docs, the docs-site run commands and the `components` skill; 04 `database` skill counts, Terraform and the overlay build, gates and listings on the final tip; 05 the local upgrade proof from v2.21; 06 the full single-mode run on the upgraded database (orchestrator); 07 opt-in runs, plants P1–P4, SC4 re-check and records (orchestrator).

---

## Answered (locked)

### S1. Rebase now? (research S1; SC4)

- [x] ★ **(a) No rebase.** SC4 recorded as met at the 2026-12-20 rebuild (base `akita-ship-wip` `1fe3f8ec2` unmoved, PR #960 clean, migration numbers against v2.20 `d262fa148` and v2.21 `e2cfc601a`, XC-4/SRV-1/XC-56 ancestors of the base); re-checked at the close; STATE's stale base line corrected. Answered by the operator 2026-12-21. Plans 274-01 Task 2 (record), 274-07 Task 3 (re-check, STATE).
- [ ] (b) Wait for v2.20 to restack and land, then rebase, re-check and close. **stop** (hard to reverse; date unknown).
- [ ] (c) Rebase onto `main`. Not applicable: akita → main is draft PR #910. **stop**.

### S2. Where CLOSE-03 is proven (research S2, D5)

- [x] ★ **(a) A local scratch deployment**: a worktree at the base on the shared stack, reset to `00037` with no seed, v2.21's bootstrap, seed and serve, snapshot; `migration up`; the tip with the same `.env`; snapshot; diff against the allowlist; `project_domains` = 0. A hosted upgrade is listed as an operator item in `274-HUMAN-UAT.md`. Answered by the operator 2026-12-21. Plan 274-05.
- [ ] (b) Hosted staging (`00025` → `00037` and a v2.21 image, observe, then `00038`–`00046`, functions, image, observe). **stop** (two irreversible hosted pushes; operator-run).

### S5. The full run and the upgrade (research S5, D5)

- [x] ★ **(a) One full single-mode run on the database upgraded from v2.21**, no `yarn db:reset` between the upgrade and the run, judged against `E2E-EXPECTED.json` (1199) with summed deltas 0 and the title comparison; the opt-in runs after a reset. Answered by the operator 2026-12-21. Plans 274-06 (run), 274-07 Task 1 (opt-in runs).
- [ ] (b) A full run after a reset plus a second full run on the upgraded database (about 3 h).
  - Change: 274-06 gains a run `274-full-reset` after a `yarn db:reset` that follows `274-full`, judged the same way. Not stop.
- [ ] (c) A full run after a reset plus a scoped set on the upgraded database.
  - Change: 274-06 runs the scoped set (`voter-journey`, `contestant-journey`, `admin-access`, `support-tickets`, `candidate-mail`, `invitation-contract`, `bank-auth`, one `--project` each) on the upgraded database, then resets and runs the full suite. Not stop.

### S6. Milestone-close posture (research S6, F14)

- [x] ★ **(a) 274 closes on its own four criteria**; the milestone later closes with Known Gaps (STATIC-04/05, INFRA-01..03 hosted applies, 272's hosted items, deferred human items left open). The milestone close is not planned here; 274-07 writes the Known Gaps list into STATE. Answered by the operator 2026-12-21.
- [ ] (b) The milestone waits for v2.20 and the hosted applies.
  - Change: none in 274's plans; 274-07's STATE entry says the milestone waits. Not stop.

---

## Answered at ★ (revisable)

### S3. The 273 plants at 274 (research S3)

- [x] ★ **(a) Re-run P1–P4** against the renamed `two-project-isolation`, each red in the tests 273 recorded with 273's failure texts, after the clean green run. P5 is not re-run: a run of the project does not seed the suite project (it depends on nothing and follows a reset), so P5 would need 273's seeding recipe rebuilt. Plan 274-07 Task 2.
- [ ] (b) None (the move is behaviour-neutral by D4's title equality and rename diff).
  - Change: 274-07 Task 2 is dropped; the record cites the 273 plant runs. Not stop.
- [ ] (c) All eight (P1–P5, W1–W3).
  - Change: 274-07 Task 2 adds P5 with the suite project seeded for one run (the recipe rebuilt as a script in this phase directory; the suite's `app_settings.settings` saved and restored) and W1–W3 (three wrapper plants, each `wrapper-exit` 6, `exit` 1). Not stop.

### S4. What "no behaviour change" means (research S4)

- [x] ★ **(a) No change the operator did not accept**: a written allowlist (F12's eight intended single-mode differences, plus the schema and function-shape additions of `00038`–`00046` read from the migrations diff), committed before the upgrade is observed; a difference outside it is handed back. The two removed static keys are named in the upgrade passage. Plans 274-05 Task 1 (allowlist), 274-03 Task 1 (passage).
- [ ] (b) Literal (no difference at all). Not achievable: SUP and TEN-05 change single-mode surfaces by design.
  - Change: 274-05 Task 3 fails on any difference; CLOSE-03 cannot close. Not stop, not recommended.

### S7. The deferred human items (research S7)

- [x] ★ **Listed below for ticking**; 274-07 Task 3 records each outcome in its UAT file. 273 UAT item 2 is resolved by `35c89b3b5`.
- [ ] Leave all open for the milestone close.
  - Change: 274-07 records them as Known Gaps of the milestone. Not stop.

### S8. CI jobs for the opt-in projects (research S8)

- [x] ★ **(a) None now**; recorded as debt in STATE (274-07 Task 3).
- [ ] (b) Jobs in `.github/workflows/main.yaml` for `downstream-fixture` and the three host-mode projects, like the consent-free job.
  - Change: a new task in 274-02 (four jobs, `yarn lint:workflows`); unmeasured on the runner, so the first CI run of the PR is their evidence. Not stop.

---

## Deferred human items (S7)

Tick one box per item. 274-07 Task 3 writes the result into the UAT file named.

| Item | Source | What | Accept | Send back | Leave for milestone close |
|---|---|---|---|---|---|
| 271-1 | `271-HUMAN-UAT.md` 1 | Merge judgement calls from the 2026-12-20 move onto akita-ship-wip (Support in `ADMIN_FEATURE_PAGES`, condensation locales, `bodySizeHandle` route ids, `rpcRefusalOf` codes, `ImportRow` naming) | [ ] | [ ] | [ ] |
| 271-2 | `271-HUMAN-UAT.md` 2 | Phase 271's close and executor choices (fixes `96ef43754`, `a88ddaa02`; the alias names; `hrefFor`; `projectChoices` fail-closed; the CLAUDE.md wording of `aee7de343`) | [ ] | [ ] | [ ] |
| 271-3 | `271-HUMAN-UAT.md` 3 | Visual check of the downstream seams (needs a person at a browser: `OPENVAA_INSTANCE_DIR=tests/downstream-fixture/instance yarn dev`, `/admin/ext/overview`, phone and desktop, light and dark) | [ ] | [ ] | [ ] |
| 272-4 | `272-HUMAN-UAT.md` 4 | Phase 272's reversible executor choices (272-16-SUMMARY § Pending operator review) | [ ] | [ ] | [ ] |
| 273-1 | `273-HUMAN-UAT.md` 1 | Phase 273's reversible executor choices (273-06-SUMMARY § Pending operator review) | [ ] | [ ] | [ ] |
| 273-2 | `273-HUMAN-UAT.md` 2 | The two CLAUDE.md sentences | resolved: applied by `35c89b3b5` | — | — |
| 272-1..3 | `272-HUMAN-UAT.md` 1–3 | Hosted: Idura registration and a third-subdomain sign-in; hosted smoke over `smoke_hosts`; hosted multi-project load run | hosted, after the 264 applies | — | Known Gap (S6) |

---

## Open questions

### D1 / Q1. Where the four specs go and their names

- [ ] ★ **`specs/admin/downstream-fixture.spec.ts` (`downstream-fixture`); `specs/host-mode/{central-bank-id,central-recovery,two-project-isolation}.spec.ts`** (projects of the same names) (D-01).
- [ ] All four in `specs/ops/`, beside `edge-host-mode`.
  - Change: 274-02 Task 1's targets and `testDir`s; the README rows; 274-06/07 commands unchanged (project names stay). Not stop.

### D2 / Q3. The `E2E-EXPECTED.json` decision

- [ ] ★ **Opt-in, no key**; `total` stays 1199; counts recorded in the SUMMARY and STATE (D-02).
- [ ] (b) A sibling `restack/E2E-EXPECTED-OPT-IN.json` for the six local opt-in projects.
  - Change: 274-02 Task 2 writes it (`{project: {count, flags}}`); 274-07 judges the opt-in runs against it. Not stop.

### D3. Address prefixes on the move

- [ ] ★ **The downstream prefix (`downstream-fixture-`) and also `central-recovery-` and `e2e-273-` join `INVITATION_ADDRESS_PREFIXES`**; bodies otherwise unchanged (D-03).
- [ ] Only the downstream prefix, as 271 handed over.
  - Change: 274-02 Task 1 adds one constant, not three. Not stop.

### D4. Proof the moved specs are the same tests

- [ ] ★ **Four `--list` title pairs equal with the project segment dropped, `git diff -M` renames, one green run per renamed project** (D-04).
- [ ] Also a red run per renamed project (a planted failure each).
  - Change: 274-02 Task 3 adds four planted runs. Not stop.

### Q2. Keep `_scratch/README.md`?

- [ ] ★ **Yes, with an empty table**; the policy outlives the milestone (D-05).
- [ ] Remove the directory.
  - Change: 274-02 Task 2 deletes the README; the policy's home becomes `tests/README.md`. Not stop.

### Q4. The upgrade snapshot's frontend

- [ ] ★ **A production build (`node build`)** for both v2.21 and the tip (D-12, D-14).
- [ ] `yarn dev` (quicker).
  - Change: 274-05 Tasks 2–3 serve with `yarn dev` from each checkout. Not stop.

### Q5. Where the upgrade passage lives

- [ ] ★ **`deployment/+page.md` § "Upgrading a single-project deployment"** (D-07 (iv)).
- [ ] `operations/+page.md`.
  - Change: 274-03 Task 1's file and the guide's link. Not stop.

### Q6. When the `database` skill's counts are re-measured

- [ ] ★ **274-04, on the freshly reset database of the gates** (D-09).
- [ ] 274-07, after its reset.
  - Change: the `SKILL.md` edit moves from 274-04 Task 1 to 274-07 Task 1. Not stop.

### Q7. Re-check SC4 at the end

- [ ] ★ **Yes**: a final `git fetch` and the three ancestor checks before the records; stop if the base moved (D-21).
- [ ] No (274-01's record stands).
  - Change: 274-07 Task 3 drops the re-check. Not stop.

### U1. The suite's local fixtures on the upgraded database

The upgraded database has no `seed.sql` rows (a hosted deployment has none), while every local E2E run starts from a database that has them (the default project `…0001`, its settings, users and grants).

- [ ] ★ **Apply `apps/supabase/supabase/seed.sql` with `psql` before the full run**: all nine `INSERT`s are `ON CONFLICT`, nothing is dropped, and a re-snapshot shows the scratch deployment's rows unchanged (D-17).
- [ ] Make the v2.21 state from the worktree's `supabase db reset` **with** its seed, so the seed rows are there from the start (the deployment then sits beside the local default project, as on a developer's stack).
  - Change: 274-05 Task 2 resets without `--no-seed`; 274-06 Task 1 drops the bridge. Not stop; less faithful to a hosted deployment.

### C1. The close's opt-in runs

- [ ] ★ **Six**: `two-project-isolation`, `central-recovery`, `central-bank-id`, `downstream-fixture`, `edge-host-mode`, `analytics-consent-free` (D-19).
- [ ] Only the four renamed projects and `two-project-isolation`'s plants.
  - Change: 274-07 Task 1 drops `edge-host-mode` and `analytics-consent-free`. Not stop.

### Q8. Plan count and waves

- [ ] ★ **Seven plans in seven sequential waves** (D-22, Revision 1): the gates move before the upgrade because they need a reset database and the full run needs the upgraded one; 274-03 follows 274-02 because both work in one tree.
- [ ] The research's five plans in four waves.
  - Change: 274-04's gates and 274-06's run merge into a single close plan with the gates first on a reset database, then the upgrade proof made again before the run. Not stop.

---

## Answers applied

(Filled here by 274-01 Task 1, one line per item: the box as found and, for a non-★ non-stop answer, the plan and task that apply it. Later executors record what they applied in their own SUMMARY; the SUMMARYs reference this section rather than repeating it.)

Read by 274-01 Task 1 on 2026-12-21 at tip `5654d8c31`. No **stop** box is ticked, and no non-★ box is ticked: the eight ticked boxes are the ★ of S1–S8, and every open item was left unticked, which accepts its ★, so no plan or task changes. The phase proceeds.

- **S1** ★ (a) ticked (locked, operator 2026-12-21) → no rebase; SC4 recorded at the 2026-12-20 rebuild and re-checked at the close. 274-01 Task 2 (record), 274-07 Task 3 (re-check, STATE base line) as written.
- **S2** ★ (a) ticked (locked, operator 2026-12-21) → the upgrade proof on a local scratch deployment; the hosted upgrade is `274-HUMAN-UAT.md` item 1. 274-05 as written.
- **S3** ★ (a) ticked (answered at ★, revisable; not revised) → plants P1–P4 re-run against `two-project-isolation`; P5 and W1–W3 not re-run. 274-07 Task 2 as written.
- **S4** ★ (a) ticked (answered at ★, revisable; not revised) → no change outside a written allowlist committed before the upgrade is observed; the two removed static keys named in the upgrade passage. 274-05 Task 1, 274-03 Task 1 as written.
- **S5** ★ (a) ticked (locked, operator 2026-12-21) → one full single-mode run on the upgraded database, no reset in between, judged against `E2E-EXPECTED.json` (1199); the opt-in runs after a reset. 274-06, 274-07 Task 1 as written.
- **S6** ★ (a) ticked (locked, operator 2026-12-21) → 274 closes on SC1–SC4; the milestone later closes with Known Gaps, listed in STATE by 274-07. As written.
- **S7** ★ ticked (answered at ★, revisable; not revised) → the deferred human items listed for ticking below; 274-07 Task 3 records each outcome. As written.
- **S8** ★ (a) ticked (answered at ★, revisable; not revised) → no CI jobs for the opt-in projects; debt recorded in STATE by 274-07 Task 3. As written.
- **D1 / Q1** no box ticked → ★: `specs/admin/downstream-fixture.spec.ts` and `specs/host-mode/{central-bank-id,central-recovery,two-project-isolation}.spec.ts`, projects of the same names. 274-02 Task 1 as written.
- **D2 / Q3** no box ticked → ★: opt-in, no key in `E2E-EXPECTED.json`, `total` stays 1199; counts in the SUMMARY and STATE. 274-02 Task 2, 274-07 as written.
- **D3** no box ticked → ★: `downstream-fixture-`, `central-recovery-` and `e2e-273-` join `INVITATION_ADDRESS_PREFIXES`; bodies otherwise unchanged. 274-02 Task 1 as written.
- **D4** no box ticked → ★: four `--list` title pairs equal with the project segment dropped, `git diff -M` renames, one green run per renamed project; no planted run for the move. 274-02 Task 3 as written.
- **Q2** no box ticked → ★: `_scratch/README.md` kept with an empty table. 274-02 Task 2 as written.
- **Q4** no box ticked → ★: a production build (`node build`) for both v2.21 and the tip. 274-05 Tasks 2–3 as written.
- **Q5** no box ticked → ★: the upgrade passage in `deployment/+page.md` § "Upgrading a single-project deployment". 274-03 Task 1 as written.
- **Q6** no box ticked → ★: the `database` skill's counts re-measured in 274-04 on the freshly reset database of the gates. 274-04 Task 1 as written.
- **Q7** no box ticked → ★: SC4 re-checked at the end (fetch and the three ancestor checks before the records; stop if the base moved). 274-07 Task 3 as written.
- **U1** no box ticked → ★: `apps/supabase/supabase/seed.sql` applied with `psql` before the full run. 274-06 Task 1 as written (with Revision 2's bridge accounting).
- **C1** no box ticked → ★: six opt-in runs (`two-project-isolation`, `central-recovery`, `central-bank-id`, `downstream-fixture`, `edge-host-mode`, `analytics-consent-free`). 274-07 Task 1 as written.
- **Q8** no box ticked → ★: seven plans in seven sequential waves. As written.

Deferred human items (S7), each row as found:

- **271-1** no box ticked → open; 274-07 Task 3 records it (left for the milestone close unless the operator ticks a box before then).
- **271-2** no box ticked → open; 274-07 Task 3 records it.
- **271-3** no box ticked → open (needs a person at a browser); 274-07 Task 3 records it.
- **272-4** no box ticked → open; 274-07 Task 3 records it.
- **273-1** no box ticked → open; 274-07 Task 3 records it.
- **273-2** resolved: applied by `35c89b3b5`; 274-07 Task 3 records it as resolved.
- **272-1..3** hosted, after the 264 applies → a Known Gap of the milestone (S6); 274-07 Task 3 records it.
