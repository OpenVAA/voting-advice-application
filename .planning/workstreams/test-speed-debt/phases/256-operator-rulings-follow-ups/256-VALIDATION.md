---
phase: 256
slug: operator-rulings-follow-ups
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-15
---

# Phase 256 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `256-RESEARCH.md` § 7.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend, dev-seed, scripts), Playwright through `tests/scripts/e2e-run.sh`, pgTAP (gate only) |
| **Config file** | `apps/frontend/vitest.config.ts`, `packages/dev-seed/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx vitest run <file>`; `yarn workspace @openvaa/dev-seed test:unit` |
| **Full suite command** | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/256-final --no-db-reset --no-watch` |
| **Estimated runtime** | quick: under 60 s; `yarn test:unit`: about 150 s; a `perm-closed-project` chain or the full run: about 50-60 min |

---

## Sampling Rate

- **After every task commit:** the touched workspace's quick command, plus `check`/`typecheck` where the task names them.
- **After every plan:** the plan's targeted E2E runs (CONTEXT D-08), judged by the D-10 run check and against `255-final` plus the earlier 256 plans' deltas (D-09); or the recorded no-run reason.
- **Before `/gsd:verify-work`:** plan 05's gates and its full run must be green.
- **Max feedback latency:** 60 s for unit feedback; E2E feedback is per plan.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 256-01-01 | 01 | 1 | SC-1 | T-256-01, T-256-SC | modules only from declared, exact-pinned packages | unit (guard) + lock | `npx vitest run scripts/i18n/inlangModules.test.ts`, `yarn install --immutable`, `yarn dedupe --check`, one svelte lock entry | ❌ W0 (created red first) | ⬜ pending |
| 256-01-02 | 01 | 1 | SC-1 | — | N/A | unit | `npx vitest run scripts/i18n/` (instance rebasing, guard remedy) | ✅ (cases added red first) | ⬜ pending |
| 256-01-03 | 01 | 1 | SC-1, SC-5, SC-6 | T-256-02 | offline compile and build full | build proof + E2E targeted | offline `paraglide:compile` and `build`, `turboBuildInputsGate`, `256-01-*` D-10 check | ✅ | ⬜ pending |
| 256-02-01 | 02 | 2 | SC-2 | T-256-04, T-256-06 | label is text only | unit | `npx vitest run src/lib/utils/linkText.test.ts`, dedupe, `yarn why tldts` | ✅ (cases added red first) | ⬜ pending |
| 256-02-02 | 02 | 2 | SC-2 | T-256-05 | no markup from an item, also on the server | unit (DOM + SSR) + bundle | `npx vitest run src/lib/components/infoAnswer/`, `check`, bundle figures | ❌ W0 (`InfoAnswer.ssr.test.ts` created red first) | ⬜ pending |
| 256-02-03 | 02 | 2 | SC-5, SC-6 | — | N/A | E2E targeted | `256-02-*` D-10 check | ✅ | ⬜ pending |
| 256-03-01 | 03 | 3 | SC-3 | T-256-07 | N/A | unit | `yarn workspace @openvaa/dev-seed test:unit`, `typecheck` | ❌ W0 (`defaultElectionName.test.ts` created red first) | ⬜ pending |
| 256-03-02 | 03 | 3 | SC-5, SC-6 | — | N/A | record | reach grep; no run (no gate project seeds `default`) | ✅ | ⬜ pending |
| 256-04-01 | 04 | 4 | SC-4 | T-256-08, T-256-09, T-256-10 | harness on loopback, state restored | spike measurement | scratch results M1-M5; `git status` clean for product paths | n/a (scratchpad) | ⬜ pending |
| 256-04-02 | 04 | 4 | SC-4, SC-6 | — | N/A | record | spike note and todo checks (`not measured`, recommendation, `needs_decision: yes`) | ✅ | ⬜ pending |
| 256-05-01 | 05 | 5 | SC-5 | — | N/A | gates | install, dedupe, build, format, typecheck, lint, unit, check, test:db, lint:sql, workflows, planning-refs | ✅ | ⬜ pending |
| 256-05-02 | 05 | 5 | SC-5 | T-256-12 | every test one result | full E2E | `256-final` D-10 check, 139 projects, identities vs `255-final` | ✅ | ⬜ pending |
| 256-05-03 | 05 | 5 | SC-1..SC-6 | T-256-11 | no force push | record | todo ledger check, STATE, akita | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky (not admitted: a flaky test blocks, CLAUDE.md E2E Hard Rule)*

---

## Wave 0 Requirements

- [ ] `apps/frontend/scripts/i18n/inlangModules.test.ts` — the modules guard (256-01 Task 1, red on the CDN URLs)
- [ ] `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.ssr.test.ts` — the server render of a link list (256-02 Task 2, red on the lazy component)
- [ ] `packages/dev-seed/tests/templates/defaultElectionName.test.ts` — the year pin (256-03 Task 1, red on 2026)

Each is created by the task that needs it, red first, before the implementation; no separate Wave 0 plan.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Firefox and Safari behaviour of the Voter App in a third-party iframe | SC-4 | Neither browser is installed here and `playwright install` is not run (CONTEXT D-05) | The operator's measurement list in `256-SPIKE-EMBEDDING.md` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or a recorded measurement
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for unit feedback
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
