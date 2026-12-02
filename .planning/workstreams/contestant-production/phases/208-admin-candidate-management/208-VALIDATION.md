---
phase: 208
slug: admin-candidate-management
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-02
---

# Phase 208 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `208-RESEARCH.md` § Validation Architecture; the planner fills the per-task map.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (frontend; `apps/supabase` Edge pure modules); pgTAP via `supabase test db`; Playwright + axe through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `apps/supabase/supabase/tests/database/*.test.sql`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx svelte-kit sync && yarn test:unit -- <paths>`; `yarn workspace @openvaa/supabase test:unit`; `cd apps/supabase/supabase/functions && npx deno check .`; `yarn workspace @openvaa/frontend check` for `.svelte` edits |
| **pgTAP** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset && yarn workspace @openvaa/supabase test:db'` |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-NN-<name> --no-db-reset --no-watch --project admin-contestants'` |
| **Covering E2E (contestant write path)** | same wrapper with `--project perm-closed-project` |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-full --no-db-reset --no-watch'` (phase's final plan only) |
| **Estimated runtime** | Quick < 60 s; pgTAP ~3 min with reset; `admin-contestants` a few minutes; `perm-closed-project` and full ~42-45 min with `E2E_SLOW_HOST=1` |

Docker is not started at boot: `openvaa-stack-up` (under the lock) before pgTAP or E2E. Every E2E run, `openvaa-stack-up` and `yarn db:reset` runs under the E2E lock (STATE.md convention).

---

## Sampling Rate

- **After every task commit:** the quick vitest / deno / pgTAP subset the task touches
- **After every plan:** red-first then green targeted E2E for every new or rewritten test (`--project admin-contestants`); a plan touching the contestant write path ends with `--project perm-closed-project`
- **Before `/gsd:verify-work`:** one full-suite run, judged against `merge-kit3-full` (872) with the summed deltas
- **Max feedback latency:** 60 s for the quick subset

---

## Per-Task Verification Map

Requirement / decision → test (to be bound to task ids by the planner):

| Req / Decision | Behavior | Test Type | File |
|----------------|----------|-----------|------|
| ADMIN-04 SC1, D-02/D-03/D-06 | List per tab, 50/page, URL state, open a contestant | E2E | `tests/tests/specs/admin/admin-contestants.spec.ts` |
| D-05 / D-06 | Search over displayed columns (masked id, symbol; not party/constituency names); filters; paging | pgTAP + unit + E2E | admin page query pgTAP; `listQuery.test.ts` |
| D-09 | Mask never throws; `010190-***X`; placeholder email never shown; reveal audit-logged | pgTAP + unit + E2E | identity mask pgTAP; Edge mask test |
| D-07 / D-08 | Support summary; invitation state, re-issue, change invited address | Edge unit + pgTAP + E2E | `contestant-admin/*.test.ts`; admin entity writes pgTAP |
| D-10 | Address change confirmed at once; notice to both; refused when taken or placeholder | Edge unit + E2E | spec + Mailpit |
| D-11 | Link by account state; single use; shared throttle; audit without link | Edge unit + pgTAP + E2E | spec (copy → open → second open fails) |
| D-12 | Detach removes only the grant | pgTAP + E2E | admin entity writes pgTAP |
| D-13 / D-14 | Names on confirmed entity; confirm both ways behind dialog | pgTAP + E2E | spec |
| D-15 | Stale admin save and stale contestant save/autosave refused (OV007); chained versions; draft kept | unit + pgTAP + E2E | version guard pgTAP; `entityUserDataState`/`answerAutosave` tests |
| D-17 | One row per action, field names not values; project admins read only | pgTAP + E2E | audit log pgTAP |
| D-18 / SC3 | Candidate and other-project admin refused: pages, actions, Edge Function, RPCs | E2E + pgTAP | spec; `07-rpc-security` census |
| SC2 / FIX-05 | Contestant sees admin's change on next in-entity navigation | E2E | spec, two contexts |
| WCAG | Axe light + dark on list tabs, empty and no-result states, contestant page, dialogs | E2E | `declareLightAndDarkScans` in the spec |
| i18n | 7 catalogues complete | unit | `translations.test.ts` |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

- [ ] `tests/tests/specs/admin/admin-contestants.spec.ts` + fixtures; Playwright project `admin-contestants` (leaf on `data-setup-base`, in `PERM_CHAIN_ANCHOR`)
- [ ] Reserved unconfirmed base rows in `packages/dev-seed/src/templates/e2e/base.ts`
- [ ] pgTAP files (numbered highest + 1 at execution)
- [ ] Edge unit tests under `functions/contestant-admin/`
- [ ] `adminApp.contestants` message catalogues × 7

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Wording of the address-change notice mails (fi, sv) | D-10 | Native review | Joins Phase 206's native-review pass |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60 s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
