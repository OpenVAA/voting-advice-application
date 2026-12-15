---
phase: 220
slug: admin-branding-editor-and-branded-account-mail
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-15
---

# Phase 220 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 220-RESEARCH.md § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (app-shared, frontend, dev-seed, `apps/supabase` functions), pgTAP (`supabase test db`), Playwright E2E |
| **Config file** | `packages/app-shared/vitest.config.*`, `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | the touched workspace's vitest subset (`yarn workspace @openvaa/app-shared test:unit`; `cd apps/frontend && yarn vitest run <paths>`; `yarn workspace @openvaa/supabase test:unit`) |
| **Full suite command** | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/220-full --no-db-reset --no-watch` |
| **Estimated runtime** | unit ~120 s; pgTAP ~60 s; full E2E ~56 min |

---

## Sampling Rate

- **After every task commit:** the touched workspace's vitest subset (pgTAP when SQL changes).
- **After every plan:** red-then-green one-project runs for new or rewritten specs, then one targeted green `e2e-run.sh --project <p>` run per affected project (CLAUDE.md operator ruling 2026-11-09); deltas recorded against `tests/e2e-runs/219-full-2` (1059).
- **Before `/gsd:verify-work`:** the phase's final plan makes one full-suite run, green, judged against 1059 plus the summed deltas.
- **Max feedback latency:** 120 s for unit sampling.

---

## Per-Task Verification Map

Filled in by the planner per plan; every task carries an `<automated>` verify. Requirement → test map:

| Requirement | Behavior | Test Type | Automated Command | File Exists |
|-------------|----------|-----------|-------------------|-------------|
| BRAND-05 | `evaluateTheme`/`measureThemeContrast` report every pair per scheme; `deriveTheme`/`checkThemeContrast` unchanged | unit | `yarn workspace @openvaa/app-shared test:unit` | ❌ W0 |
| BRAND-05 | Contrast grid shows ratio and pass/fail as text; Save disabled and failing pairs named | component | frontend vitest | ❌ W0 |
| BRAND-05 | Actions: gate before form read; 401/403; invalid palette 400 with issues; an invalid unrelated member refused and named (D-11); merge preserves other members; 409 on concurrent edit; uploads removed on failure; replaced objects deleted | unit | frontend vitest | ❌ W0 |
| BRAND-05 | SVG sanitiser corpus; magic-byte checks; woff2 face detection; localized poster alt (D-12) | unit | frontend / app-shared vitest | ❌ W0 |
| BRAND-05 (SC3) | Non-holders of `project.edit_app_settings` cannot update `customization` or write `<p>/project/branding/*` (D-10) | pgTAP | `yarn workspace @openvaa/supabase test:db` | partial |
| BRAND-05 (SC1-3) | Editor flows end to end; voter app shows change on next load; non-holder refused through the editor and the direct path | E2E | `e2e-run.sh --project perm-branding-editor` | ❌ W0 |
| BRAND-06 | `account_access_mail_settings` answers the branding subset only | pgTAP | `yarn workspace @openvaa/supabase test:db` | ❌ W0 |
| BRAND-06 | Content-colour parity with `deriveTheme`; SVG-only logo → text; unbranded HTML byte-identical; every locale renders | unit | `yarn workspace @openvaa/supabase test:unit` | ❌ W0 |
| BRAND-06 (SC4) | Mailpit: branded sign-in and recovery mails in every supported locale; unbranded mail unchanged | E2E | mail project in the perm chain | ❌ W0 |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

- [ ] app-shared theme tests for `evaluateTheme`/`measureThemeContrast`
- [ ] woff2 reader tests moved with the reader
- [ ] frontend SVG sanitiser test (malicious corpus + benign logo)
- [ ] branding page server-action tests
- [ ] `functions/_shared/mailBranding.test.ts` (parity)
- [ ] pgTAP test for the mail settings branding subset and the non-holder refusals
- [ ] `perm-branding-editor` spec + triad in `PERM_CHAIN` + raster logo fixture for the mail proof

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Production upload body limit (`BODY_SIZE_LIMIT`) | BRAND-05 | E2E runs on the Vite dev server, which has no adapter-node limit | After deploy, upload the largest permitted file through the editor on staging |
| Branded mail in real mail clients | BRAND-06 | Mailpit shows HTML, not client rendering | Send a sign-in mail from staging to Gmail/Outlook/Apple Mail and look |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120 s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
