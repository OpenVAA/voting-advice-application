---
phase: 208
slug: admin-candidate-management
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-02
---

# Phase 208 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `208-RESEARCH.md` § Validation Architecture; the per-task map is bound to the plans' task ids (208-NN-Tn).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (frontend; `apps/supabase` Edge pure modules; app-shared); pgTAP via `supabase test db`; Playwright + axe through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `apps/supabase/supabase/tests/database/*.test.sql`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && npx svelte-kit sync && yarn vitest run <paths>`; `yarn workspace @openvaa/supabase test:unit`; `cd apps/supabase/supabase/functions && npx deno check .`; `yarn workspace @openvaa/frontend check` for `.svelte` edits |
| **pgTAP** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset && yarn workspace @openvaa/supabase test:db'` |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-NN-<name> --no-db-reset --no-watch --project admin-contestants'` |
| **Covering E2E (contestant write path, account-access moves, base dataset)** | same wrapper with `--project perm-closed-project` (plans 06 and 07) |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-full --no-db-reset --no-watch'` (plan 11 only, after a database reset) |
| **Estimated runtime** | Quick < 60 s; pgTAP ~3 min with reset; `admin-contestants` a few minutes; `perm-closed-project` and full ~42-45 min with `E2E_SLOW_HOST=1` |

Docker is not started at boot: `openvaa-stack-up` (under the lock) before pgTAP or E2E. Every E2E run, `openvaa-stack-up` and `yarn db:reset` runs under the E2E lock (STATE.md convention; 208-01-PLAN.md § conventions block).

---

## Sampling Rate

- **After every task commit:** the quick vitest / deno / pgTAP subset the task touches (each task's `<verify>`)
- **After every plan:** red-first then green targeted E2E for every new test (02, 09, 10 on `admin-contestants`; 07 on `perm-candidate-editing`); covering `perm-closed-project` runs in 06 (for 02, 03, 06) and 07 (for 05, 07); 01, 04, 08 have no served change (decided in 208-01's budget)
- **Before `/gsd:verify-work`:** plan 11's full-suite run, judged against `merge-kit3-full` (872) with the summed deltas (02 +2, 07 +4, 09 +12, 10 +21 as planned)
- **Max feedback latency:** 60 s for the quick subset
- **Wave order:** wave 1's plans share one working tree, so they run one at a time in the order 01, 03, 02 (02's red and green `admin-contestants` runs start only after 01 and 03 have committed their last task); waves 2-9 run 04, 05, 06, 07, 08, 09, 10, 11 one at a time, so no plan's commits or red window fall inside another plan's targeted or covering run

---

## Per-Task Verification Map

| Task | Req / Decision | Behavior | Test Type | Automated command / file | Status |
|------|----------------|----------|-----------|--------------------------|--------|
| 208-01-T1 | D-09, D-13, D-14, D-15, D-17, D-12, D-08 | schema source of audit log, mask, admin write RPCs | grep gate | `grep -c OV007 schema/507-…sql` | ✅ |
| 208-01-T2 | D-17, D-09, D-13/14, D-15, D-12, D-08, D-18 | audit RLS, mask never throws, admin writes + OV007 (only for a newer visible row; any other refusal 42501) + refusals, detach sticky | pgTAP + unit | `64-admin-audit-log`, `65-identity-mask`, `66-admin-entity-writes`; `placeholderEmail.test.ts` | ✅ |
| 208-01-T3 | schema push (local) | migration applies; types; equivalence; lint | pgTAP + gates | `yarn db:reset && test:db`, `check:schema-equivalence`, `db:lint:sql` | ✅ |
| 208-02-T1 | SC1 data | reserved unconfirmed rows | unit | `packages/dev-seed yarn vitest run` | ✅ |
| 208-02-T2 | SC1/SC3 harness | project, personas, dataset tests red→green | E2E | `--project admin-contestants` (`208-02-*`) | ✅ |
| 208-03-T1 | D-08 (service route) | shared modules moved, no behaviour change; trufflehog exact-path exclusion moved with `signInLink.test.ts`; archived spike sources untouched | unit + deno | `test:unit`, `deno check .`, `mailedLink.test.ts`, scoped `git grep` (excluding `.planning` and `.claude/skills/*/sources/**`) | ✅ |
| 208-03-T2 | D-09 config | mask spec from env/Terraform, never throws | unit + asserts | `identityMask.test.ts`; `assert:edge-*`, `assert:hosted-settings-parity` | ✅ |
| 208-03-T3 | D-06, D-08 | request contract | unit | `contestant-admin/contract.test.ts` | ✅ |
| 208-04-T1 | D-05/06/07/09/10/11 | service-role definers in schema + migration; one privileged helper used by every path | grep gate | `grep -c "SECURITY DEFINER" schema/508-…sql` | ✅ |
| 208-04-T2 | D-05, D-06, D-07, D-09, D-10, D-11, D-17, D-18 | search/filters/paging, placeholder, mask, summary, reveal, link throttle, address check, privileged (account path and invitation addressed to a privileged account, send and copy), census | pgTAP | `67-admin-contestant-reads`, `07-rpc-security` | ✅ |
| 208-05-T1 | D-15 contestant | OV007 on stale contestant writes, chaining; lock OV002 asked before the version on both RPCs; visible-and-current refused write 42501 | pgTAP | `68-entity-version-guard` + updated 10/19/33/36/55 | ✅ |
| 208-05-T2 | D-15 | writer sends/returns versions, maps OV007 | unit | `src/lib/api/adapters/supabase` | ✅ |
| 208-05-T3 | D-15 | state chains versions, keeps draft, reloads | unit | `src/lib/contexts/contestant`, whole frontend suite | ✅ |
| 208-06-T1 | D-07..D-11 | operations, notice mails, no secrets in logs; a `privileged` link refusal mints nothing | unit | `test:unit -- contestant-admin mailTemplates` | ✅ |
| 208-06-T2 | D-08, D-18 | gate order, served locally | unit + probe | `flowConformance.test.ts`, `deno check .`, OPTIONS/401 probe | ✅ |
| 208-06-T3 | regression | account-access projects, base dataset | E2E | `--project perm-closed-project` (`208-06-*`) | ✅ |
| 208-07-T1 | D-15 UX | autosave `changed` state | unit | `src/lib/contestant`, `translations.test.ts` | ✅ |
| 208-07-T2 | D-15 UX | save pages show changed, keep draft | unit + check | whole frontend suite, `check` | ✅ |
| 208-07-T3 | D-15 | contestant stale save in browser; regression | E2E | `perm-candidate-editing` red; `perm-closed-project` green (`208-07-*`) | ✅ |
| 208-08-T1 | D-06..D-14 | writer methods, result schemas; `uploadEntityImage` carries the expected version, OV007 → changed | unit | `adminWriter` tests, app-shared schema tests, `assert-project-scoped-queries` | ✅ |
| 208-08-T2 | D-01, D-02, D-03, D-06 | URL query, column map, routes, catalogues | unit | `src/lib/admin src/lib/routes src/lib/i18n`, `assert:i18n-catalog-namespaces` | ✅ |
| 208-09-T1 | D-03, D-04, WCAG | table + nomination cell | unit | `src/lib/admin/contestants` | ✅ |
| 208-09-T2 | SC1, D-02, D-06 | list route, home, menu | unit + check | whole frontend suite, `check` | ✅ |
| 208-09-T3 | SC1, SC3, D-05, D-06, WCAG | list/search/filters, page + function refusals, scans | E2E | `admin-contestants` red→green, `admin-access` (`208-09-*`) | ✅ |
| 208-10-T1 | D-18, D-13, D-15 | localized names merged per locale (others survive); ten actions gated first; portrait upload version-guarded | unit + check + grep | `localizedField.test.ts`; `check`; grep count 10 | ✅ |
| 208-10-T2 | D-07..D-14, D-17 | page and dialogs; per-locale name inputs; portrait form version | unit | `AccountSummary`, `EntityFieldsForm` tests; whole suite | ✅ |
| 208-10-T3 | SC1 open, SC2/FIX-05, D-13, D-14, D-15, WCAG | open, rename (+ other locales survive), portrait + stale upload refused, confirm, admin version refusal; page and confirm-dialog scans | lint + listing | eslint; `playwright test --list` (9 entries); run in T4 | ✅ |
| 208-10-T4 | SC2, SC3, D-09..D-12, WCAG | address, links, reveal, detach, invitation, refusals at page/action/RPC; copy-link and detach-dialog scans | E2E | `admin-contestants` red→green over T3 and T4 titles (`208-10-*`), +21 | ✅ |
| 208-11-T1 | docs | docs, skills (`SKILL.md` refusal codes gain OV007), todo | format | `yarn format:check` + greps | ✅ |
| 208-11-T2 | phase gate | full suite reconciled; unit suite | E2E + unit | `208-full`; `yarn test:unit` | ✅ |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

- [x] `tests/tests/specs/admin/admin-contestants.spec.ts` + fixtures; Playwright project `admin-contestants` (leaf on `data-setup-base`, in `PERM_CHAIN_ANCHOR`) — 208-02
- [x] Reserved unconfirmed base rows in `packages/dev-seed/src/templates/e2e/base.ts` — 208-02
- [x] pgTAP files (numbered highest + 1 at execution) — 208-01, 208-04, 208-05
- [x] Edge unit tests under `functions/contestant-admin/` — 208-03, 208-06
- [x] `adminApp.contestants` message catalogues × 7 — 208-08

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Wording of the address-change notice mails and of the contestant's "changed elsewhere" message (fi, sv) | D-10, D-15 | Native review | Joins Phase 206's native-review pass |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s (quick subset)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** complete, 2026-12-03 (plan 11).

- **Full run:** `tests/e2e-runs/208-full` at `e048af022`, on a database reset to this tree (migrations 00001..00015 applied before and after): 911 passed, 0 failed, 0 did not run, 0 flaky, 0 skipped; wrapper exit 0; no void marker.
- **Reconciliation:** against `merge-kit3-full` (872, `5808a4e68`): `admin-contestants` 0 -> 35 (208-02 +2, 208-09 +12, 208-10 +21), `perm-candidate-editing` 28 -> 32 (208-07 +4), the other 134 projects unchanged; 872 + 39 = 911. See `evidence/208-11-full-run.md` (`PHASE_E2E=green`).
- **Unit:** `yarn test:unit` green on `ebb438a14`; pgTAP 76 files / 3382 tests green on the reset database.
- **SC2 (FIX-05):** the contestant sees an admin's rename on the next in-entity navigation in the profile, the menu heading and the home greeting, without a reload (`admin-contestants` rename test; red `208-11-rename-red`, green `208-11-rename-green`).
- **Manual-only:** the fi/sv wording of the address-change notice and of "changed elsewhere" stays with Phase 206's native review.
