# Phase 273: operator round

**Phase:** 273 Two-Project Isolation Proof (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-21, with the plans, by a planning subagent of the main session (no discuss-phase; `273-CONTEXT.md` is in assumptions style).
**How to answer:** tick one box per item. The ★ box is the recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless it says **stop**.

Plan 273-01's first task reads this file and records the answers under "Answers applied" at its end. It stops and hands back only when a non-★ box marked **stop** is ticked. For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

**Already answered by the operator on 2026-12-21 (S1, S2, S3):** recorded below as ticked; they are locked, not open.

**Hard to reverse, and therefore stop items wherever they appear:** any leak switch in product code (an environment flag or a test-only module, D5 (c)); a schema change (none is needed, research F12); performing any operator touchpoint (there is none in this phase). Every ★ answer is reversible: the phase adds no migration and changes no product source file.

References: `273-RESEARCH.md` (F1–F13, D1–D8, P1–P16, A1–A6, Q1–Q7), `273-CONTEXT.md` (D-01–D-16). Plans: 01 the host-mode preflight and its planted wrapper runs; 02 the scratch project, its two projects and test (0); 03 tests (1)–(5) under bursts and plants P1–P3; 04 the `projectChoices` unit test, test (6) and plant P4; 05 test (7), support across two projects, and plant P5; 06 orchestrator close.

---

## Answered (locked)

### S1. SC3's closing full run (research D7)

- [x] ★ **Move it to Phase 274 with a dated ROADMAP note**, as 272 did; the new two-project scratch spec is added to 274's canonical-suite paragraph; 273 closes on scoped runs. Answered by the operator 2026-12-21. Plan 273-06 Task 3 (note and paragraph), Task 2 (scoped runs).
- [ ] A full `single`-mode run at 273's close (~42 min on this box).
  - Change: 273-06 Task 2 adds the run last, judged against `270.1-full-4` with 273's delta 0; contradicts the policy of 2026-12-18. Not stop.

### S2. The planted leaks (research D6)

- [x] ★ **All five, P1–P5**, each seen red in one run of its own, applied as a patch file from `plants/` and reverted with `git diff --quiet` verified; no product environment flag or test-only module. Answered by the operator 2026-12-21. Plans 273-03 (P1, P2, P3), 273-04 (P4), 273-05 (P5).
- [ ] (b) P1 only.
  - Change: 273-03 Task 2 runs P1 alone; 273-04 and 273-05 run no plant, so each of tests (6) and (7) is seen red in a first run made before the grants or opt-ins it reads are written. Not stop.
- [ ] (c) P1 and P3.
  - Change: 273-03 Task 2 drops P2; 273-04 and 273-05 run no plant, as in (b). Not stop.

### S3. `projectChoices` in host mode (271's hand-over; research D8)

- [x] ★ **(b) A unit test of the protected layout's choices in `host` mode for α, β and γ**, red under a planted control, plus browser checks of the landing and the cross-project 404s on the central host. Answered by the operator 2026-12-21. Plan 273-04 Task 1 (unit), Task 2 (test (6)).
- [ ] (a) Lift the wrapper's refusals of `PLAYWRIGHT_DOWNSTREAM_FIXTURE` with either host-mode flag for this project and read the fixture's selection in the spec.
  - Change: a new task in 273-02 (`tests/scripts/e2e-run.sh` refusals at the two combinations, `e2eRunFrontendHostMode.test.ts`, `e2eRunEdgeHostMode.test.ts`, a third flag on every 273 run command); 273-04 Task 2 reads the selection in AdminNav. Not stop.
- [ ] (c) Defer to Phase 274.
  - Change: 273-04 Task 1 is dropped; 273-06 records the hand-over. Not stop.

---

## Open questions

### D1. The host-mode preflight's checks

- [ ] ★ **H1 the database's `project_for_host(<tenant host>)`, H2 the served `data-project-id`, H3 a fresh unmapped host and the central host's `/` each answer 404 with no project**, only under `E2E_FRONTEND_HOST_MODE`, after `assertServedApp` and instead of `assertServedProject` (D-01, D-02).
- [ ] **H3 through the central host only** (no random label).
  - Change: 273-01 Task 1 drops the unmapped-host request and its unit case; a server with a mis-set `DEPLOYMENT_HOSTS` that still pins a project could then pass. Not stop; not recommended.

### D2. How each abort is seen red

- [ ] ★ **Unit cases (one per abort, with a planted control) and three planted wrapper runs W1–W3, each exit 6, then one green host-mode and one green single-mode run** (D-04).
- [ ] **Unit only.**
  - Change: 273-01 Task 3 makes only the two green runs; SC1's "aborts naming both ids" is then never seen on a real server. Not stop.

### D3. Where the spec lives and under which flags

- [ ] ★ **One scratch project `scratch-two-project-isolation` under both host-mode flags**, no dependency, one worker (D-05).
- [ ] **Two projects**: an isolation project under the frontend flag alone (tests 0–6) and a support project under both (test 7).
  - Change: 273-02 Task 1 adds two config entries and two README rows; 273-05 writes test (7) in a second spec file; every later run command and 273-06's table gain a fifth run. Not stop.

### D4. The two projects

- [ ] ★ **Two projects of the spec's own** (fixed ids `…273a01`/`…273b01`, labels `e2e-273-a`/`e2e-273-b`), distinct by construction in data, contact, overrides, default locale (A `en`, B `fi`) and subset (A `[en, fi]`, B `[fi, sv]`), with α, β and γ (D-07, D-08).
- [ ] **The suite project as A**, one project of the spec's own as B.
  - Change: 273-02 Task 2 creates B only; global setup's locale reset and the other host-mode scratch specs then share A's state, so the spec must restore A's locales and overrides in `afterAll`. Not stop; not recommended.

### D5. How a leak is planted

- [ ] ★ **Patch files in `plants/`**, applied for one wrapper run and reverted, `git diff --quiet` asserted; committed as planning artefacts so 274 can re-run them (D-11). (Locked in substance by S2.)
- [ ] (b) Ad-hoc temporary edits described in the SUMMARY (the 272-07 practice).
  - Change: 273-03, 04, 05 write no patch file; a plant cannot be re-run at 274 from the record. Not stop.
- [ ] (c) A development-only environment flag or a test-only module behind an alias. **stop** (a product seam that exists only for tests; contradicts S2).

### Q1. Where the host-mode function lives

- [ ] ★ **`tests/tests/support/servedProject.ts`**, beside `describeServedProject`, with `assertServedProject` moved there unchanged; unit tests in `tests/tests/utils/servedProject.test.ts` (D-03).
- [ ] **A new `tests/tests/support/hostModePreflight.ts`**, `assertServedProject` left in global setup.
  - Change: 273-01 Task 1's files (`hostModePreflight.ts`, `hostModePreflight.test.ts`); the single-mode function gets no unit pin. Not stop.

### Q2. A "not host mode" check in single mode

- [ ] ★ **No.** Single mode stays byte-identical; a host-mode server on `localhost` already answers 404 and fails today's check ("attribute absent").
- [ ] **Yes**, single mode also asserts that a fresh `*.localhost` host serves the pinned project.
  - Change: 273-01 Task 2 adds the call to the single branch; every run's preflight changes, and 273-06 then needs more single-mode closing runs. Not stop; not recommended.

### Q3. Are W1–W3 worth three runs

- [ ] ★ **Yes**, each aborts before any spec body (D-04).
- [ ] **W1 only** (the measured gap).
  - Change: 273-01 Task 3 drops W2 and W3. Not stop.

### Q4. A sequential control for plant P3

- [ ] ★ **Optional**, recorded as a `test.step` inside a burst test if cheap; never a test of its own (D-12).
- [ ] **Required.**
  - Change: 273-03 Task 1 adds the step to tests (2) and (3); Task 2's P3 record must show it green while the burst is red. Not stop.

### Q5. The two 272 host-mode scratch projects at close

- [ ] ★ **Both run at close** (their preflight branch changed) (D-14).
- [ ] **Only `scratch-central-bank-id`.**
  - Change: 273-06 Task 2 drops `scratch-central-recovery`. Not stop.

### Q6. The per-project analytics switch

- [ ] ★ **Out of the spec**: no SSR observable; unit-proven by 263/267; listed under Deferred.
- [ ] **In the spec**, through the analytics relay's answers per host.
  - Change: a test (8) in 273-05 Task 1 posting to the relay on each host with the projects' switches set apart, asserting the relay's per-project answer; the listing ceiling rises by one. Not stop.

### Q7. Plan count and waves

- [ ] ★ **Six plans in six sequential waves** (D-15): the research's breakdown, with 04 and 05 in waves of their own because both append to the spec file and every E2E run serializes on one stack.
- [ ] **04 and 05 merged** into one plan.
  - Change: one plan with test (6), test (7), the unit test and plants P4 and P5 (four tasks); 06 becomes 05. Not stop.

### C1. The closing runs (273-06)

- [ ] ★ **Four scoped runs**: `invitation-contract` (single mode), `scratch-central-recovery`, `scratch-central-bank-id`, `scratch-two-project-isolation` (D-14).
- [ ] **Also `edge-host-mode`** (6 tests; the frontend in single mode with the functions in host mode).
  - Change: 273-06 Task 2 adds it as run 2. Not stop.

---

## Answers applied

(Filled here by 273-01 Task 1, one line per item: the box as found and, for a non-★ non-stop answer, the plan and task that apply it. Later executors record what they applied in their own SUMMARY; the SUMMARYs reference this section rather than repeating it.)

Read by 273-01 Task 1 on 2026-12-21 at tip `123909ae0`. No **stop** box is ticked, and no non-★ box is ticked: every open item was left as written, which accepts its ★, so no plan or task changes.

- **S1** ★ ticked (locked, operator 2026-12-21): the closing full run moves to Phase 274 with a dated ROADMAP note. Applied by 273-06 Tasks 2–3 as written.
- **S2** ★ ticked (locked, operator 2026-12-21): all five plants P1–P5, one red run each, from patch files. Applied by 273-03, 273-04, 273-05 as written.
- **S3** ★ (b) ticked (locked, operator 2026-12-21): the unit test of `projectChoices` in host mode plus the browser 404s. Applied by 273-04 Tasks 1–2 as written.
- **D1** no box ticked → ★: H1 database mapping, H2 served id, H3 a fresh unmapped host and the central host's `/` answer 404. Applied by 273-01 Tasks 1–2.
- **D2** no box ticked → ★: unit cases with a planted control, three planted wrapper runs W1–W3, then one green host-mode and one green single-mode run. Applied by 273-01 Tasks 1 and 3.
- **D3** no box ticked → ★: one scratch project `scratch-two-project-isolation` under both host-mode flags. 273-02 as written.
- **D4** no box ticked → ★: two projects of the spec's own (`…273a01`, `…273b01`). 273-02 as written.
- **D5** no box ticked → ★: patch files in `plants/` (the stop alternative (c) not ticked). 273-01 Task 3 (W1–W3), 273-03..05 (P1–P5).
- **Q1** no box ticked → ★: the host-mode function in `tests/tests/support/servedProject.ts`, `assertServedProject` moved there unchanged; tests in `tests/tests/utils/servedProject.test.ts`. 273-01 Tasks 1–2.
- **Q2** no box ticked → ★: no new check in single mode. 273-01 Task 2.
- **Q3** no box ticked → ★: W1, W2 and W3, three runs. 273-01 Task 3.
- **Q4** no box ticked → ★: the sequential P3 control optional, a `test.step` if cheap. 273-03 as written.
- **Q5** no box ticked → ★: both 272 host-mode scratch projects run at close. 273-06 as written.
- **Q6** no box ticked → ★: the analytics switch out of the spec, deferred. No plan change.
- **Q7** no box ticked → ★: six plans in six sequential waves. No plan change.
- **C1** no box ticked → ★: four scoped closing runs. 273-06 as written.
