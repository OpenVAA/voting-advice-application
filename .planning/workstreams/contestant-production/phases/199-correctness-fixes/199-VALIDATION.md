---
phase: 199
slug: correctness-fixes
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-11-28
---

# Phase 199 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest 5.0.2 (jsdom, `globals: true`) for unit and component tests; Playwright 1.63.0 for E2E |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run <paths>` (e.g. `src/lib/components/input/Input.selectMultiple.svelte.test.ts`), plus `yarn workspace @openvaa/frontend check` (svelte-check) for `.svelte` edits |
| **Full suite command** | Unit: `yarn test:unit`. Targeted E2E per plan: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-<plan>-<project> --no-db-reset --no-watch --project <p>`. Full E2E (final plan only): `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` |
| **Estimated runtime** | Quick: < 30 s. Targeted E2E: a few minutes per project. Full E2E: ~42 min on this host with `E2E_SLOW_HOST=1` |

Docker is not started at boot: run `openvaa-stack-up` from the repo root before each E2E run. E2E runs share one Supabase stack, so browser-proof runs are serial even when plans run in parallel.

---

## Sampling Rate

- **After every task commit:** `cd apps/frontend && yarn vitest run <touched test files>` (< 30 s), plus `yarn workspace @openvaa/frontend check` for `.svelte` edits
- **After every plan:** each new or rewritten E2E test red first, then green, in its own project; then one targeted green run per affected project after the plan's last code commit (the wrapper keeps only its last `--project`); record the project test-count deltas and title pins against the last full run
- **Before `/gsd:verify-work`:** one complete full-suite E2E run in the final plan, after Phase 197 (PERF-05) is green, judged against the last full run with the summed deltas; then scan that run's dev-server log for the FIX-06 `reading 'map'` line (expect 0). `yarn test:unit` green
- **Max feedback latency:** 30 seconds (unit/component); E2E is per plan, never per task

A red or "did not run" test in a targeted run blocks the plan. A run that exits 8 with `VOID-host-suspend.txt` is not evidence; run again under a new `--run-dir`.

---

## Per-Task Verification Map

Plan numbers are provisional (RESEARCH recommends six fix plans plus a closing full-run plan; FIX-06 and FIX-08 both edit `contestant-journey.spec.ts`, so they go in different waves or one plan). The planner renumbers task ids.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 199-01-01 | 01 | 1 | FIX-05 | Stale authorisation (Elevation) | Load calls `depends(CONTESTANT_ENTITY_DEPENDENCY)`; still no tracked `url`, no `route`, only the two entity params; server re-checks membership on every rerun | unit | `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.tracking.test.ts"` | ✅ extend | ⬜ pending |
| 199-01-02 | 01 | 1 | FIX-05 | — | `afterNavigate` invalidates the key inside one entity; not on `enter`, another entity or (if taken) question → question; identical data re-applies nothing, changed data calls `setDataRoot` and `init` | component | `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.svelte.test.ts"` | ✅ extend | ⬜ pending |
| 199-01-03 | 01 | 1 | FIX-05 | Stale authorisation (Elevation) | Admin adds or removes a nomination (and changes answers) → shown after the next in-app navigation, nobody signed out; existing `gate:`/`preview:` stale-browser tests stay green | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-perm-unnominated-entities --no-db-reset --no-watch --project perm-unnominated-entities` (also `perm-contestant-nominations`, `contestant-journey`) | ✅ spec, ❌ new tests | ⬜ pending |
| 199-02-01 | 02 | 1 | FIX-06 | — | A prop change after mount with no value does not throw (ordered and unordered); options still render | component | `cd apps/frontend && yarn vitest run src/lib/components/input/Input.selectMultiple.svelte.test.ts` | ❌ W0 | ⬜ pending |
| 199-02-02 | 02 | 1 | FIX-06 | — | Journey profile steps 12-13 raise no `pageerror` matching `reading 'map'` | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-02-contestant-journey --no-db-reset --no-watch --project contestant-journey` | ✅ extend | ⬜ pending |
| 199-03-01 | 03 | 1 | FIX-07 | — | Base candidate's profile fits 320 and 390 px, translations hidden and shown; language label stays in the accessibility tree (`aria-labelledby` resolves) | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-contestant-entry-phone --no-db-reset --no-watch --project contestant-entry-phone` | ✅ spec, ❌ new tests | ⬜ pending |
| 199-04-01 | 04 | 2 | FIX-08 | — | Escape closes the drawer and returns focus to the menu button; does nothing when closed, when already `defaultPrevented`, or under an open modal | component | `cd apps/frontend && yarn vitest run src/lib/layouts/main/Layout.svelte.test.ts` | ✅ extend | ⬜ pending |
| 199-04-02 | 04 | 2 | FIX-08 | — | Escape closes the contestant drawer in a browser, focus on `nav-menu-toggle` | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-04-contestant-journey --no-db-reset --no-watch --project contestant-journey` (+ `perm-1e1cg1co`, `perm-disable-election-1co` regression) | ✅ extend | ⬜ pending |
| 199-05-01 | 05 | 1 | FIX-09 | XSS through link-list items (Tampering) | Two links → two anchors with distinct `href`s; an invalid item is skipped; `checkUrl` per item and `sanitizeHtml` on the joined HTML stay | component | `cd apps/frontend && yarn vitest run src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` | ❌ W0 | ⬜ pending |
| 199-05-02 | 05 | 1 | FIX-09 | — | InfoAnswer's consumers render green | E2E | `--project voter-journey`, `--project contestant-journey` (preview) | ✅ | ⬜ pending |
| 199-06-01 | 06 | 1 | FIX-10 | Override template injection (Tampering) | Omitted param → no `undefined` (Paraglide shape) and no raw `{x}` (override); parse/format error → `undefined` so `t()` falls back; only `''` is filled | unit | `cd apps/frontend && yarn vitest run src/lib/i18n/tests/wrapper.test.ts src/lib/i18n/tests/overrides.test.ts` | ❌ W0 wrapper / ✅ overrides (rewrite one case) | ⬜ pending |
| 199-07-01 | 07 | 3 | all | — | Complete full-suite run green against the last full run with summed deltas; dev-server log has 0 `reading 'map'` lines | E2E (full) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts` plus a harness `.svelte` under `apps/frontend/src` that spreads a `$derived` props object into `Input` (FIX-06)
- [ ] `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` (FIX-09)
- [ ] `apps/frontend/src/lib/i18n/tests/wrapper.test.ts` (FIX-10)
- No framework install needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Multi-text row unchanged on wide screens | FIX-07 | Visual: no automated assertion pins the 1280 px layout | Open the base candidate's profile at 1280 px and confirm the `[qu-info-multipleText]` rows stay on one line with the buttons beside the field |

All other phase behaviors have automated verification.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
