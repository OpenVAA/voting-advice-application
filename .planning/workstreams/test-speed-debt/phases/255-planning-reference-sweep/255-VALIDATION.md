---
phase: 255
slug: planning-reference-sweep
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-15
---

# Phase 255 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `255-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | The phase's own instruments with fixture self-tests (`tools/census.mjs`, `tools/comments-only.mjs`, `tools/ledger.mjs`); Vitest (workspaces, `tests/`, `scripts/`, `infra/`); pgTAP (`supabase test db`); Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | each workspace's `vitest.config.ts`; `tests/vitest.config.ts`; `tests/playwright.config.ts`; `scripts/fixtures/report-planning-refs/` |
| **Quick run command** | `node <tools>/comments-only.mjs --base <plan base> -- <paths>` and `node <tools>/census.mjs --assert-zero -- <paths>` |
| **Full suite command** | `yarn lint:check`, `yarn test:unit`, `yarn report:planning-refs`, `yarn workspace @openvaa/supabase test:db`, and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/255-final --no-db-reset --no-watch --vite-debug` |
| **Estimated runtime** | quick: seconds; a batch's gates: a few minutes; `test:db`: about 2 min; the full run: about 60 min |

`<tools>` is `.planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools`.

---

## Sampling Rate

- **After every file a sweep plan edits:** `comments-only.mjs --base <plan base> -- <file>`.
- **After every sweep plan:** the census `--assert-zero` over the plan's scope, `comments-only.mjs` over the plan's range, `ledger.mjs verify` over the plan's ledger, and the tree's gates (CONTEXT D-10). No targeted E2E run unless a comparison leaves a Svelte markup residual (D-06, D-15).
- **Before `/gsd:verify-work`:** plan 10's whole-range proof, gates and `255-final` must be green.
- **Max feedback latency:** seconds for the proof and census; minutes for the batch gates.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 255-01-01 | 01 | 1 | SC-1 | T-255-02 | N/A | fixture self-test + census | `census.mjs --self-test` (`ROWS` equal to CONTEXT D-23's canonical table; one fixture per canonical row, `.sh`, dotted id, `see` survivors, `$#`, `//` in a template literal; red = exit 1, D-27); totals equal RESEARCH § 2 and § 2a; `--citations --check` fixture | ✅ (red first, exit 1) | ✅ green |
| 255-01-02 | 01 | 1 | SC-2 | T-255-01 | string, code, moved-directive and hash-family code edits (`$#`, `${x#y}`), SQL `--` in a string, TOML `"""` detected | fixture self-test + Svelte pairs | `comments-only.mjs --self-test`; three real `.svelte` `--pair` checks (equal copy, unequal planted text); clean tree equal; HEAD = origin | ✅ (red first, exit 1) | ✅ green |
| 255-02-01 | 02 | 2 | SC-2 | T-255-04 | replay never writes code | self-test (throwaway repo) | `ledger.mjs --self-test --only extract,replay` (several runs per hunk, adjacent hunks, CRLF, no final newline; D-28) | ✅ (red first, exit 1) | ✅ green |
| 255-02-02 | 02 | 2 | SC-2 | T-255-05, T-255-06 | genuine conflicts stay marked | self-test (throwaway repo) | `ledger.mjs --self-test`; HEAD = origin | ✅ (red first, exit 1) | ✅ green |
| 255-03-01 | 03 | 3 | SC-1, SC-2 | T-255-07 | served modules unchanged | proof + census | `comments-only.mjs --nonempty --expect-files N` (D-38), `census.mjs --assert-zero` (gate + escape rows) over `_guards`, `api`, `census.mjs --citations --check` | ✅ (plan 01) | ✅ green |
| 255-03-02 | 03 | 3 | SC-2 | T-255-08 | N/A | gates + ledger | frontend check/lint/unit, `assert:comment-hygiene`, `ledger.mjs verify` | ✅ | ✅ green |
| 255-04-01 | 04 | 4 | SC-1, SC-2 | T-255-10, T-255-11 | authorisation helpers and Svelte output unchanged | proof + census | `comments-only.mjs --nonempty --expect-files N` (D-38) (incl. Svelte compile), `census.mjs --assert-zero -- apps/frontend`, `--citations --check`, milestone artefact and no `v2.N` in `(located)/+layout.server.ts` | ✅ | ✅ green |
| 255-04-02 | 04 | 4 | SC-2 | T-255-12 | N/A | gates + ledger | frontend gates, `ledger.mjs verify` | ✅ | ✅ green |
| 255-05-01 | 05 | 5 | SC-1, SC-2 | T-255-13, T-255-14, T-255-15 | mail rules, API limits, migrations unchanged | proof + census | `comments-only.mjs --nonempty --expect-files N` (D-38) (whole-line hash/SQL rule), census, `--citations --check`, `git diff --quiet` on migrations | ✅ | ✅ green |
| 255-05-02 | 05 | 5 | SC-2 | T-255-13 | N/A | gates + ledger | deno check, functions lint, Supabase unit, `db:lint:sql`, `ledger.mjs verify` | ✅ | ✅ green |
| 255-06-01 | 06 | 6 | SC-1, SC-2 | T-255-16, T-255-18 | RLS assertions unchanged | proof + census + pgTAP base | `comments-only.mjs --nonempty --expect-files N` (D-38), census over `apps/supabase`, `--citations --check`, base `test:db` totals saved to `artefacts/255-06-pgtap-base.txt` | ✅ | ✅ green |
| 255-06-02 | 06 | 6 | SC-2 | T-255-16, T-255-17 | pgTAP plan and pass counts equal | pgTAP + ledger | `test:db` totals diffed against the artefact, `ledger.mjs verify` | ✅ | ✅ green |
| 255-07-01 | 07 | 7 | SC-1, SC-2 | T-255-19, T-255-21 | seeding and configs unchanged | proof + census | `comments-only.mjs --nonempty --expect-files N` (D-38), `census.mjs --assert-zero -- packages`, `--citations --check` | ✅ | ✅ green |
| 255-07-02 | 07 | 7 | SC-2 | T-255-20 | N/A | gates + ledger | four workspaces' typecheck/lint/unit, format, `ledger.mjs verify` | ✅ | ✅ green |
| 255-08-01 | 08 | 8 | SC-1, SC-2 | T-255-22, T-255-24 | image-build refusals unchanged | proof + census + line count | `comments-only.mjs --nonempty --expect-files N` (D-38), census over all four trees, `--citations --check` (`e2e-run.sh` line count), `bash -n`, `--list` saved to `artefacts/255-08-list-base.txt` | ✅ | ✅ green |
| 255-08-02 | 08 | 8 | SC-2 | T-255-23 | no test renamed or dropped | `--list` + gates + ledger | `--list` diffed against the artefact, `typecheck:tests`, `eslint tests`, tests/infra unit, `ledger.mjs verify` | ✅ | ✅ green |
| 255-09-01 | 09 | 9 | SC-1 | T-255-25 | N/A | fixture self-test (unit) | `scripts/tests/reportPlanningRefs.test.ts` red against the stub (exit 1 exactly); fixtures per rule-3 row (ten gate rows, four escape rows; CONTEXT D-23) | ✅ (created red first: exit 1, 7 of 7 fixtures failing) | ✅ green |
| 255-09-02 | 09 | 9 | SC-1 | T-255-25, T-255-26, T-255-27 | planted reference detected; nothing blocked (report-only, D-20) | self-test + planted check | `report-planning-refs.mjs --self-test`, repo-gates unit, `yarn report:planning-refs` at 0 findings, `--print-rows` equal to CONTEXT D-23's `rule 3` lines, not in `lint:check`, guard unchanged | ✅ | ✅ green |
| 255-10-01 | 10 | 10 | SC-1, SC-2 | T-255-28, T-255-30 | replay reproducible | ledger verify + proof | exempt trees and migrations unchanged since `04b6fd763`; `ledger.mjs verify` over all ledgers, whole-range `comments-only.mjs --nonempty --expect-files N` (D-38), census and rule 3 zero, `--assert-clean` exit 1 recorded and classified; replay dry runs on the three origin tips | ✅ | ✅ green |
| 255-10-02 | 10 | 10 | SC-2 | T-255-29 | N/A | gates + E2E full | every gate (a fix extracts `ledger/255-10.json` and reruns verify and proof, D-34); newest counted `255-final*` (D-32): wrapper-exit 0, D-14 counts, 139 projects, 1034 titles equal to `artefacts/254-final-titles.txt`, head = gate tip outside `.planning`, empty worktree-status | ✅ | ✅ green |
| 255-10-03 | 10 | 10 | SC-1, SC-2 | — | N/A | records | todos in completed with `resolves_phase: 255`; follow-ups filed; STATE, ROADMAP; third todo (found after close, D-35); SC1 recorded by D-35's standard; `akita-ship-wip` fast-forwarded and equal, or `akita-ship-wip: diverged` in STATE (D-33, D-37) | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `tools/census.mjs` with fixtures (plan 01) — the comment-scoped census every sweep plan's verify uses
- [x] `tools/comments-only.mjs` with fixtures (plan 01) — the D-06 proof every sweep plan's verify uses
- [x] `tools/ledger.mjs` with its throwaway-repository self-test (plan 02) — extract and verify in every sweep plan
- [x] `scripts/tests/reportPlanningRefs.test.ts` (plan 09) — rule 3's self-test in the unit suite

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| A rewritten comment keeps its meaning and reads as a sentence | SC1 (CLAUDE.md § Comment Hygiene) | meaning is judgement; the proof only shows nothing but comments changed | each sweep SUMMARY gives before/after examples; the phase verifier reads a sample of each batch's diff (`git show <style commit>`) |
| No historical narrative left in a swept block | SC1 | narrative is not pattern-matchable | same sample read; the skill's lesson 22 (a grep all-clear is not a prose check) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for the per-file proof
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planned 2026-12-15; executed 2026-12-15. Every task is green, and the counted full run is `tests/e2e-runs/255-final`: 1034/1034 in 139 projects, titles equal to `254-final`.
