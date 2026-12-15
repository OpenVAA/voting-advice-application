---
phase: 254
slug: milestone-code-debt
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-14
---

# Phase 254 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `254-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (workspaces, `tests/`, `scripts/`, `infra/`), Playwright through `tests/scripts/e2e-run.sh`, pgTAP |
| **Config file** | each workspace's `vitest.config.ts`; `tests/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <ws> test:unit -- <file>` for the touched workspace |
| **Full suite command** | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/254-final --no-db-reset --no-watch --vite-debug` |
| **Estimated runtime** | quick: under 60 s; `yarn test:unit`: about 150 s; a `perm-closed-project` chain or the full run: about 50-60 min |

---

## Sampling Rate

- **After every task commit:** the touched workspace's unit tests (the quick command), plus `check`/`typecheck` where the task names them.
- **After every plan:** the plan's targeted E2E runs (CONTEXT D-15), judged by the D-16a run check and against 253-final plus the earlier plans' deltas (D-16).
- **Before `/gsd:verify-work`:** plan 13's gates and its full run must be green.
- **Max feedback latency:** 60 s for unit feedback; E2E feedback is per plan.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 254-01-01 | 01 | 1 | SC-5 | T-254-01 | N/A | E2E timing | A1 runs, D-16a check | ✅ | ✅ green |
| 254-01-02 | 01 | 1 | SC-5 | T-254-02 | branch restored at recorded SHA | E2E timing | B and A2 runs, D-16a check, branch/clean-tree check | ✅ | ✅ green |
| 254-01-03 | 01 | 1 | SC-5 | T-254-01 | N/A | unit + E2E (tree verdict only) | guarding test red→green; `perm-closed-project` run | ✅ | ✅ green (host verdict: no code change) |
| 254-02-01 | 02 | 2 | SC-5 | T-254-03 | load stopped by pid | E2E under load | ≥5 non-void `254-02-load-*` runs | ✅ | ✅ green (5/5, 0 socket losses) |
| 254-02-02 | 02 | 2 | SC-5 | T-254-04 | N/A | E2E / record | todo resolution; red→green if reproduced | ✅ | ✅ green (ruled not reproducible; operator questions split) |
| 254-03-01 | 03 | 3 | SC-1 | T-254-05, T-254-06 | password never printed; blank URL fails | unit | `yarn workspace @openvaa/supabase test:unit -- databaseUrl` | ✅ (created red first) | ✅ green |
| 254-03-02 | 03 | 3 | SC-1 | — | N/A | typecheck | `yarn workspace @openvaa/data typecheck && yarn workspace @openvaa/matching typecheck` | ✅ | ✅ green |
| 254-03-03 | 03 | 3 | SC-1 | T-254-07 | N/A | unit (workflow pin) | `yarn test:unit:infra && yarn lint:workflows` | ✅ | ✅ green |
| 254-04-01 | 04 | 4 | SC-1 | T-254-08 | column names from COLUMN_MAP | unit | `yarn workspace @openvaa/frontend test:unit -- closedReason supabaseDataWriter selectionOrder` | ✅ | ✅ green (IN-02, IN-04 red against recorded temporary defects; IN-01 check clean) |
| 254-04-02 | 04 | 4 | SC-1 | T-254-09 | N/A | unit | `yarn test:unit:tests -- contestantReachUrl` | ✅ | ✅ green (3 negative cases red, then green) |
| 254-04-03 | 04 | 4 | SC-6 | — | N/A | E2E targeted | `254-04-*` runs, D-16a check | ✅ | ✅ green (`254-04-perm-closed-project` 1034/1034, deltas 0) |
| 254-05-01 | 05 | 5 | SC-1 | T-254-12 | host proxy untouched | reproduction | deferred-item cause + cache dir checks | ✅ | ✅ green (reproduced: offline compile's index byte-identical to the cached 95 B) |
| 254-05-02 | 05 | 5 | SC-1 | T-254-10 | empty catalogue never cached | unit + build | `yarn workspace @openvaa/frontend test:unit -- assertCompiledMessages` and forced build | ✅ (created red first) | ✅ green (offline build and compile exit 1; forced build green) |
| 254-05-03 | 05 | 5 | SC-1 | — | N/A | E2E targeted | `254-05-cold-entry-dataroot`, serve-mode plugin list | ✅ | ✅ green (7/7, deltas 0; serve lists equal) |
| 254-06-01 | 06 | 6 | SC-2 | T-254-14 | N/A | unit | `yarn workspace @openvaa/dev-seed test:unit` (seedDates, answers, determinism) | ✅ (created red first) | ✅ green (46 rows and 100/100 date answers red, then 1370/1370) |
| 254-06-02 | 06 | 6 | SC-2 | T-254-13 | no upsert-key collision | unit | `yarn workspace @openvaa/dev-seed test:unit` (fixedIdNamespace) | ✅ (created red first) | ✅ green (5 ids red, then 1372/1372; default rows byte-identical under the id mapping) |
| 254-06-03 | 06 | 6 | SC-6 | — | N/A | E2E chain | format/lint, `254-06-perm-closed-project` | ✅ | ✅ green (1034/1034, 139 projects, deltas 0; info page renders 06/15/2027) |
| 254-07-01 | 07 | 7 | SC-2 | T-254-15 | emitted rows unchanged | unit | `yarn workspace @openvaa/dev-seed test:unit -- basePrefixEquivalence` | ✅ (created red first) | ✅ green (2 structural cases red, then 4/4 and 1376/1376; digest `66342fc5…6deb` unchanged) |
| 254-07-02 | 07 | 7 | SC-6 | T-254-16 | N/A | E2E chain | `254-07-perm-closed-project` | ✅ | ✅ green (1034/1034, 139 projects, deltas 0, titles unchanged) |
| 254-08-01 | 08 | 8 | SC-3 | T-254-17, T-254-18 | one lock entry per package | unit + lock | `yarn workspace @openvaa/frontend test:unit -- linkText InfoAnswer`, lock assertions, `yarn dedupe --check` | ✅ (created red first) | ✅ green (6/8 red, then 8/8; lazy-loaded after a +112.6 kB gzip eager delta, 0 route closures hold the parser; one lock entry each) |
| 254-08-02 | 08 | 8 | SC-3 | T-254-18 | N/A | unit + lock | `yarn workspace @openvaa/frontend test:unit -- overrides`, lock assertion | ✅ | ✅ green (pin red on the missing export, then 23/23; one lock entry, dedupe clean) |
| 254-08-03 | 08 | 8 | SC-6 | — | N/A | E2E targeted | `254-08-*` runs, D-16a check | ✅ | ✅ green (`254-08-perm-closed-project` 1034/1034, 139 projects, deltas 0, titles unchanged) |
| 254-09-01 | 09 | 9 | SC-3 | T-254-19, T-254-20 | rule stays on | lint | `TURBO_FORCE=true yarn lint:check`, zero disables | ✅ | ✅ green (parser 1.13.0, one lock entry, dedupe clean; 4 directives reported unused, then removed; 0 left; lint exit 0, findings equal to the baseline's 17) |
| 254-09-02 | 09 | 9 | SC-3 | — | N/A | compile comparison | `yarn workspace @openvaa/frontend check` | ✅ | ✅ green (client and server output equal apart from the removed comment: no run, deltas 0; check 0/0, frontend unit 12251 passed) |
| 254-10-01 | 10 | 10 | SC-3 | T-254-21 | N/A | unit | `yarn workspace @openvaa/frontend test:unit -- contestantContext taskState profile questions` | ✅ (cases created red first) | ✅ green (4 taskStateWith cases red, then green; frontend 12255 passed; page test cases unchanged, members-only verify clean; check 0/0, lint exit 0 with the baseline's 17 warnings, format clean) |
| 254-10-02 | 10 | 10 | SC-6 | T-254-22 | N/A | E2E targeted | `254-10-*` runs, D-16a check | ✅ | ✅ green (`254-10-perm-closed-project-4` 1034/1034, 139 projects, deltas 0, identities equal to 253-final; a killed, a stopped and a red run on a stale raw-table DROP rule kept under `x-`) |
| 254-11-01 | 11 | 11 | SC-4 | T-254-23, T-254-24 | rotated token always written | unit | `yarn workspace @openvaa/frontend test:unit -- hooks.server server safeGetSession` | ✅ (cases created red first) | ✅ green (2 of 4 supabaseHandle cases red at `88af2768a`, all green at `4cfccfb80` with the real client; frontend 12259 passed; check 0/0, lint exit 0, format clean; cost within noise, about 25 µs per request either way) |
| 254-11-02 | 11 | 11 | SC-4 | T-254-23 | N/A | E2E red→green | red run read from results.json; green run D-16a | ✅ | ✅ green (`254-11-cold-entry-red` failed only the expired-session test, on the set-cookie assertion; `254-11-cold-entry-green` 7/7, title kept, delta 0) |
| 254-11-03 | 11 | 11 | SC-6 | T-254-25 | session not in payload | E2E chain | `254-11-perm-closed-project` | ✅ | ✅ green (`254-11-perm-closed-project` 1034/1034, 139 projects, deltas 0, identities equal to 253-final, 52.3 min; no backstop warn in the dev-server log) |
| 254-12-01 | 12 | 12 | SC-4 | — | N/A | measurement | todo re-measure section | ✅ | ✅ green (verdict disagree: 139 of 3008 files red under the root eslint and in no repo-wide lint scope; 0 disagreements inside the scopes; ESLint 10.15.0) |
| 254-12-02 | 12 | 12 | SC-4 | T-254-26, T-254-27 | autofix only inside a lint scope | unit (if disagree) | `cd scripts && npx vitest run tests/lintStagedEslint.test.ts`; `yarn lint:check` | ✅ (cases created red first) | ✅ green (7 cases red at `2be587102`, module missing; green at `bb7130970`; real staged files: a 24-error `.planning` `.mjs` passes untouched, a banned frontend import fails on the frontend config's rule; repo-gates 375 passed; lint:check exit 0; no E2E, deltas 0) |
| 254-12-03 | 12 | 12 | SC-4 | — | N/A | record | todo resolution | ✅ | ✅ green (resolution recorded, `needs_decision: no`) |
| 254-13-01 | 13 | 13 | SC-6 | — | N/A | record | D1/D2 todo, requirements-completed, 250-VERIFICATION checks | ✅ | ✅ green (VERIFY-OK; 20/20 SUMMARYs carry the field; `gh api` 0 runs on 2026-12-15, CI proofs owed) |
| 254-13-02 | 13 | 13 | SC-6 | T-254-28, T-254-29 | every test one result | gates + full E2E | all gates; `254-final` D-16a check, 139 projects | ✅ | ✅ green (12 gates exit 0; hygiene report residue equal at base and HEAD, phase 255; `254-final` 1034/1034, 139 projects, identities equal to 253-final, deltas 0, 60.9 min) |
| 254-13-03 | 13 | 13 | SC-1..SC-6 | T-254-30 | no force push | record | the 11-todo ledger check | ✅ | ✅ green (11 closed with `resolves_phase: 254`; 4 left pending with reasons) |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky (not admitted: a flaky test blocks, CLAUDE.md E2E Hard Rule)*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements: every framework and config is in place. The new test files marked ❌ W0 above are created by their own task, red first, before the code they test (TDD tasks), so no separate Wave 0 plan is needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| The voter info page renders the anchored election date | SC-2 | a rendered date is read, not asserted by any spec (no spec pins the date) | plan 06 Task 3: open the info page of the seeded base project through the dev server or the run's trace and record the date |
| The slowdown verdict | SC-5 | a judgement over measured A-B-A timings, by the rules plan 01 Task 2 states | plan 01 Task 2 |
| The 251 CI-only proofs | SC-6 (records) | need GitHub Actions runs, of which there are none | plan 13 Task 1: `gh api` check, recorded |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for unit feedback
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** complete: plan 13's gates and the full run `254-final` are green (2026-12-15)
