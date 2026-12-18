---
phase: 268
slug: per-project-locale-subsets
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-15
updated: 2026-12-15
---

# Phase 268 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `268-RESEARCH.md` § Validation Architecture, brought in line with plans 268-01 to 268-13 and `268-OPERATOR-ROUND.md` (all ★).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend, `@openvaa/core`, `@openvaa/app-shared`, `@openvaa/dev-seed`, Edge Functions under `apps/supabase`, `tests/` utilities), pgTAP (`supabase test db`), Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.*`, `tests/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run src/lib/i18n src/lib/server/i18n src/lib/routes` |
| **Full suite command** | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/268-full --no-db-reset --no-watch` |
| **Estimated runtime** | quick ~60 s; `test:db` ~5 min; a whole-suite targeted run or the full E2E run ~60 min on this host (about 1125 tests plus N) |

---

## Sampling Rate

- **After every task commit:** the task's `<automated>` command (vitest of the touched directories plus typecheck); `test:db`, `check:schema-equivalence`, `assert:migrations-frozen` and `db:lint:sql` for SQL tasks (268-02).
- **After every plan:** its targeted E2E runs after its last code commit (2026-11-09 ruling, operator round P2 ★):
  - whole suite as `--project perm-closed-project`: 268-03, 268-04, 268-05, 268-08;
  - 268-02: `candidate-mail`, `invitation-contract`, `perm-localisation-positive`;
  - 268-06: `admin-questions`, `admin-a11y-scan`;
  - 268-07: `admin-contestants`, `admin-nomination-review`, `admin-a11y-scan`, `contestant-identity-provider`, `bank-auth`;
  - 268-09: `candidate-mail`, `invitation-contract`, `contestant-password-recovery`, `perm-localisation-positive`, `admin-nomination-review`, `admin-contestants`, `contestant-journey`;
  - 268-11: `--no-deps` red control and green iteration (iteration evidence only), then `--project perm-locale-subset` (whole suite plus the spec);
  - 268-01, 268-10, 268-12: no served change, no run.
- **Seen-red controls:** pgTAP 95 authority-free writer and key-stripping writer (268-02); planted `mergeLocalizedField` dropping keys outside `locales` (268-06, 268-07); planted import of Paraglide's `localizeHref` (268-05); reader answering `null` (268-11); `e2eRunNoDeps.test.ts` before the refusal (268-11).
- **Phase gate (268-13):** `268-full` plus `268-full-consent-free`, judged against the last full run on record (`265-full`, else `restack-mt-full` 1125/1125) with the summed deltas: `+N` in `perm-locale-subset` only. A run whose `env-posture.txt` holds `no_deps=1` is never a plan's targeted evidence.
- **Max feedback latency:** 120 s for unit sampling.

---

## Per-Task Verification Map

| Criterion | Behavior | Plan | Test Type | Automated Command | File Exists | Status |
|-----------|----------|------|-----------|-------------------|-------------|--------|
| c1 | `localeOfPath`, redirect target, `localizeHref` with default ≠ base (84-case table); `effectiveProjectLocales` | 268-01 | unit | `cd apps/frontend && yarn vitest run src/lib/i18n` | ❌ W0 | ⬜ pending |
| c1 | memo answers `{defaultLocale, locales}` per project, 10 s, `forget`; two projects interleaved | 268-03 | unit | `yarn vitest run src/lib/server/i18n/projectLocales.test.ts src/lib/server/i18n/projectLocales.follow.test.ts` | renamed from `projectDefaultLocale*` | ⬜ pending |
| c1 | `custom-project` strategies, 307 prefix redirect, HTML root attributes | 268-04 | unit | `yarn vitest run src/lib/server/i18n src/hooks.server.test.ts` (or `htmlRoot.test.ts`) | ❌ W0 | ⬜ pending |
| c1 | `buildRoute`, login target, switcher, i18n context; import guard | 268-05 | unit | `yarn vitest run src/lib/routes src/lib/i18n/routingImports.test.ts src/lib/contexts/i18n src/lib/dynamic-components/navigation/languages` | ❌ W0 | ⬜ pending |
| c1 | `/` in project default; switcher shows exactly the subset; outside-subset and default prefix → 307 | 268-11 | E2E | `--project perm-locale-subset` | ❌ W0 | ⬜ pending |
| c1 regression | default = base unchanged | 268-03/04/05/08 | E2E | whole suite (`--project perm-closed-project`), `voter-locale-prefix` included | ✅ | ⬜ pending |
| c2 | readiness and admin question servers demand and read the subset only | 268-06 | unit | `yarn vitest run src/lib/admin/questions "src/routes/admin"` | partial | ⬜ pending |
| c2 | entity form renders the subset; identity-provider body refuses a locale outside it; OIDC landing locale inside it | 268-07 | unit | `yarn vitest run "src/routes/admin" src/lib/admin/contestants src/lib/server/contestant src/routes/api/contestant src/routes/api/oidc` | partial | ⬜ pending |
| c2 | a question named in `fi`/`en` only is ready; a candidate's profile offers `fi`/`en` only; admin form has no `sv` input | 268-11 | E2E | `--project perm-locale-subset` | ❌ W0 | ⬜ pending |
| c3 | `resolveMailLocale(input, settings)` with the subset at five call sites | 268-09 | unit | `yarn workspace @openvaa/supabase test:unit` | ✅ extend | ⬜ pending |
| c3 | `resolve_email_variables` / `account_access_mail_settings` on two projects | 268-02 | pgTAP | `yarn workspace @openvaa/supabase test:db` | new section in 95 | ⬜ pending |
| c3 | a stored preferred locale `sv` outside the subset → mail in `fi` | 268-11 | E2E | `--project perm-locale-subset` | ❌ W0 | ⬜ pending |
| c4 | `set_project_locales` authority, CHECK, audit; stored JSON untouched (seen red on a key-stripping writer) | 268-02 | pgTAP | `test:db` (`95-project-locales.test.sql`) | ❌ W0 | ⬜ pending |
| c4 | `pickLocalized`/`getLocalized`/`translateObject`/adapter utilities hide keys outside the subset | 268-08 | unit | `yarn workspace @openvaa/core test:unit && yarn workspace @openvaa/app-shared test:unit`; `yarn vitest run src/lib/i18n src/lib/api/adapters/supabase` | ❌ W0 | ⬜ pending |
| c4 | hidden keys kept on admin saves (seen red on a planted merge) | 268-06, 268-07 | unit | as above | partial | ⬜ pending |
| c4 | remove a locale hides its text; add back shows it; stored JSON identical | 268-11 | E2E | `--project perm-locale-subset` | ❌ W0 | ⬜ pending |
| writer | `setProjectLocales` refuses pool-external entries; `setProjectLocalesAndRefresh` forgets the memo | 268-10 | unit + live | `yarn vitest run src/lib/api/adapters/supabase/adminWriter src/lib/server/i18n/setProjectLocales.test.ts` | ❌ W0 | ⬜ pending |
| harness | `--no-deps` refused without `--project` | 268-11 | unit | `yarn vitest run --config tests/vitest.config.ts tests/tests/utils/e2eRunNoDeps.test.ts` | ❌ W0 | ⬜ pending |
| close | full suite green | 268-13 | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/268-full --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Not delivered, by decision: a question-interchange refusal (operator round Q6 ★, the interchange has no caller in the application) and a `perm-contestant-nominations` run (no 268 plan changes a route it drives; the candidate's subset is asserted in `perm-locale-subset` test 6).

---

## Wave 0 Requirements

Each is created test-first by the task that needs it (no separate Wave 0 plan):

- [ ] `apps/frontend/src/lib/i18n/routing.test.ts`, `projectLocales.test.ts`, `tests/projectLocales.scope.test.ts` (268-01)
- [ ] Paraglide runtime mock gains `defineCustomServerStrategy`, `defineCustomClientStrategy`, `deLocalizeHref` (268-01)
- [ ] `projectLocales.test.ts` / `.follow.test.ts` as `git mv` successors of `projectDefaultLocale*` (268-03)
- [ ] `strategy.test.ts`, `serverStrategy.test.ts`, `localePrefixRedirect.test.ts` (successor of `basePrefixRedirect.test.ts`), the `renderHtmlRoot` test (268-04)
- [ ] `routingImports.test.ts`, `buildRoute.locale.test.ts` (268-05)
- [ ] `95-project-locales.test.sql` (268-02)
- [ ] `setProjectLocales.test.ts` (268-10)
- [ ] `perm-locale-subset` template, spec and Playwright project after `perm-closed-project`; `e2eRunNoDeps.test.ts` (268-11)

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 120 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planned (revision 1); execution pending
