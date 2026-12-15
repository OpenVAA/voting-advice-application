---
phase: 268
slug: per-project-locale-subsets
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-15
---

# Phase 268 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `268-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend, app-shared, Edge Functions under `apps/supabase`), pgTAP (`supabase test db`), Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.*`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend test:unit src/lib/i18n src/lib/server/i18n src/lib/routes` |
| **Full suite command** | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/268-full --no-db-reset --no-watch` |
| **Estimated runtime** | quick ~60 s; `test:db` ~5 min; full E2E ~42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick unit command; `test:db` for SQL tasks.
- **After every plan:** its targeted E2E projects, red first for new or rewritten tests.
- **Phase gate:** one full run (`268-full`, plus `-consent-free`) judged against the last full run with the summed deltas (expected `+N` only in `perm-locale-subset` and any new `voter-locale-prefix` cases).
- **Max feedback latency:** 120 s for unit sampling.

---

## Per-Task Verification Map

| Criterion | Behavior | Test Type | Automated Command | File Exists | Status |
|-----------|----------|-----------|-------------------|-------------|--------|
| c1 | `localeOfPath`, redirect target, `localizeHref` with default ≠ base | unit | `… test:unit src/lib/i18n/routing.test.ts` | ❌ W0 | ⬜ pending |
| c1 | memo answers `{default, locales}` per project; two projects interleaved, unkeyed control red | unit | `… test:unit src/lib/server/i18n/projectLocales.test.ts` | ❌ W0 | ⬜ pending |
| c1 | `/` in project default; switcher shows exactly the subset; outside-subset prefix → 307 | E2E | `--project perm-locale-subset` | ❌ W0 | ⬜ pending |
| c1 regression | default = base unchanged | E2E | `--project voter-locale-prefix` | ✅ | ⬜ pending |
| c2 | readiness demands the subset only; identity-provider and interchange refuse outside it | unit | `… test:unit src/lib/admin src/lib/server/contestant`; `yarn workspace @openvaa/app-shared test:unit` | partial | ⬜ pending |
| c2 | contestant and admin forms show subset fields only | E2E | `perm-locale-subset`, `admin-questions`, `admin-contestants`, `perm-contestant-nominations` | partial | ⬜ pending |
| c3 | `resolveMailLocale(input, settings)` with the subset | unit | `yarn workspace @openvaa/supabase test:unit supabase/functions/_shared/mailTemplates.test.ts` | ✅ extend | ⬜ pending |
| c3 | `resolve_email_variables` / `account_access_mail_settings` on two projects | pgTAP | `yarn workspace @openvaa/supabase test:db` | partial | ⬜ pending |
| c4 | `set_project_locales` authority, CHECK, audit; stored JSON untouched | pgTAP | `test:db` (new file) | ❌ W0 | ⬜ pending |
| c4 | remove a locale hides its text; add back shows it | E2E | `perm-locale-subset` | ❌ W0 | ⬜ pending |
| close | full suite green | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/268-full --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/i18n/routing.test.ts`
- [ ] `apps/frontend/src/lib/i18n/projectLocales.test.ts`
- [ ] successors of `projectDefaultLocale.test.ts`, `.follow.test.ts`, `basePrefixRedirect.test.ts`
- [ ] Paraglide runtime mock gains `defineCustomServerStrategy`, `defineCustomClientStrategy`, `deLocalizeHref`
- [ ] pgTAP file for `project_locales` / `set_project_locales`
- [ ] `perm-locale-subset` spec and its project triad in `tests/playwright.config.ts`

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120 s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
