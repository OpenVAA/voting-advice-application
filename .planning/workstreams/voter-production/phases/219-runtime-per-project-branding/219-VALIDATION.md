---
phase: 219
slug: runtime-per-project-branding
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-13
---

# Phase 219 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `219-RESEARCH.md` § Validation Architecture, with `219-CONTEXT.md` § Decisions after research (pre-launch branding through a new appended migration extending `get_public_app_settings`, so pgTAP, `yarn db:types` and `yarn db:lint:sql` apply; `theme-color` from `appSettings.header.background`; the E2E brand font is the Inter bytes under a new family name).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (per workspace: app-shared, frontend, dev-seed), pgTAP via `supabase test db`, Playwright + axe (E2E, Chromium), the pinned Playwright container for screenshots |
| **Config file** | `packages/*/vitest.config.ts`, `apps/frontend/vitest.config.ts`, `apps/supabase/supabase/tests/database/*.test.sql`, `tests/playwright.config.ts`, `tests/scripts/visual-container.sh` |
| **Quick run command** | `yarn workspace @openvaa/app-shared test:unit` · `yarn build --filter=@openvaa/app-shared && yarn workspace @openvaa/frontend test:unit -- <file>` · `yarn workspace @openvaa/dev-seed test:unit -- <file>` |
| **Database** | `openvaa-stack-up` (or `yarn db:start`), then `yarn db:reset` to apply the new migration, `yarn workspace @openvaa/supabase test:db`, `yarn db:types`, `yarn db:lint:sql` |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/219-NN-<project> --no-db-reset --no-watch --project <project>'` — `<project>` from: `perm-branding` (new), `a11y-smoke`, `voter-dark-mode`, `admin-access`, `contestant-a11y-scan`, `voter-journey` (when the `ensureColors` threading changes). Run `openvaa-stack-up` from the repo root first. |
| **Full suite command** | `yarn test:unit`, then `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/219-full --no-db-reset --no-watch'` (close plan only), judged against Phase 221's green full run `221-full` (expected 1041; written by the 221 plan that writes tests/e2e-runs/221-full, 221-15). Phase 221 executes completely before Phase 219 starts; plan 04 Task 3 asserts that precondition (the 221-15 SUMMARY records a green, non-void full run; otherwise it stops and reports) and records the run in 219-04-SUMMARY.md `## Baseline`; plus the summed deltas (`perm-branding` adds its tests and its setup/teardown projects) |
| **Visual** | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/219-NN-visual-check` (close plan; expect no default-brand baseline change) |
| **Estimated runtime** | unit ~60 s per workspace · pgTAP ~1–2 min · targeted E2E 5–15 min · visual ~10 min · full E2E ~42 min (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the touched workspace's `test:unit` (after `yarn build --filter=@openvaa/app-shared` when app-shared changed); after the migration task, `yarn workspace @openvaa/supabase test:db` + `yarn db:lint:sql`.
- **Per plan close:** `yarn workspace @openvaa/frontend check` (svelte-check 0 errors), ESLint and Prettier on touched files, `yarn build`, then one targeted green E2E run per affected project after the plan's last code commit, each new or rewritten test red first, then green; record project test-count deltas and title pins against the baseline plan 04 recorded (`221-full`). Plans 04, 06 and 07 change routes every app serves, and plan 08 changes the dev-seed writer every data setup runs, so each makes one `--project perm-closed-project` run (closure = every leaf, ~42 min each); plan 09's final targeted run is also `perm-closed-project`. The spike plan (01) keeps no production code and makes no gating E2E run; its probes write into a git-ignored `tests/e2e-runs/219-01-spike/`.
- **Phase gate:** the close plan's visual check green, then the full run green and non-void (the plan-04 baseline, `221-full`, expected 1041, + deltas). Exit 8 / `VOID-host-suspend.txt` is not evidence: rerun under a new `--run-dir`.
- **Max feedback latency:** ~60 s for unit.

---

## Per-Task Verification Map

Bound to the plans (2026-12-13): 01 spike; 02 app-shared schemas, validator, fallback maths; 03 migration 00027 (pre-launch subset); 04 frontend read side; 05 dev-seed font reader, assets, admin client; 06 SSR emission (CSS builder, ProjectTheme, root head); 07 AppLogo and ensureColors; 08 dev-seed writer pass and templates; 09 perm-branding and closed-project E2E; 10 docs, visual check, full run. The dev-seed reader file is `readWoff2Metrics.ts` under `packages/dev-seed/src/fonts/`, its test under `packages/dev-seed/tests/fonts/`.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 219-01-T1, T2, T3 | 01 (spike) | 1 | BRAND-01, BRAND-02 | — | N/A | spike probes | Q1–Q6 Playwright/curl scripts; verdict table in `219-SPIKE.md` (24/24 variables in light and born-dark; plain `:root` control fails on `--line-color`; one `#project-theme` after hydration; CORS + one request per face; `culori` none; Inter `xWidthAvg` within ±5% of 978) | ❌ created by the spike | ⬜ pending |
| 219-02-T1 | 02 | 2 | BRAND-02 | T-219-01 | upload requires 400+700 or variable 400–700; upload XOR stylesheet; https only; strict asset path | unit (RED→GREEN) | `yarn workspace @openvaa/app-shared test:unit -- storedCustomization` | ✅ (extend) | ⬜ pending |
| 219-02-T2 | 02 | 2 | BRAND-04 | T-219-01, T-219-04 | `validateStoredCustomization` refuses, naming scheme, pair and ratio | unit (RED→GREEN) | `yarn workspace @openvaa/app-shared test:unit -- validateCustomization` | ❌ W0 | ⬜ pending |
| 219-02-T3 | 02 | 2 | BRAND-02 | — | N/A | unit | `yarn workspace @openvaa/app-shared test:unit -- fontFallback` (override math against the fallback constants) | ❌ W0 | ⬜ pending |
| 219-06-T1 | 06 | 4 | BRAND-01 | T-219-01 | CSS builder splices only schema-validated values; emits both schemes with `:root:root` / `:root:root:not([data-theme])`; output contains no `<` | unit (RED→GREEN) | `yarn workspace @openvaa/frontend test:unit -- projectThemeCss` | ❌ W0 | ⬜ pending |
| 219-04-T2 | 04 | 3 | BRAND-01, BRAND-04 | T-219-05 | provider derives the theme; a schema failure, a contrast failure or any other `deriveTheme` error drops only `theme` and logs, never throws | unit | `yarn workspace @openvaa/frontend test:unit -- supabaseDataProvider` | ✅ (extend) | ⬜ pending |
| 219-06-T2 | 06 | 4 | BRAND-01 | — | N/A | component (SSR) | `yarn workspace @openvaa/frontend test:unit -- ProjectTheme` (rendered SSR HTML contains a hex value, not the literal `{css}`) | ❌ W0 | ⬜ pending |
| 219-07-T2, T3, T4 | 07 | 4 | BRAND-01 (`ensureColors`) | — | N/A | unit + E2E | `yarn workspace @openvaa/frontend test:unit -- ensureColors universalDataProvider layout.tracking` (recolouring at the voter, contestant-entity and admin question-info / argument-condensation provide sites; no load changed); `--project perm-closed-project` | ✅ (extend) | ⬜ pending |
| 219-03-T1, T2 | 03 (migration) | 2 | BRAND-01, BRAND-03 (pre-launch) | T-219-06 | `get_public_app_settings` returns to anon, before `project_open_for_voters`, only the validated branding subset (theme, font, favicon, logos) and nothing else of the row | pgTAP (RED→GREEN) | `yarn workspace @openvaa/supabase test:db` (extend `apps/supabase/supabase/tests/database/38-get-public-app-settings.test.sql`; `07-rpc-security.test.sql` stays green); then `yarn db:types` (no unexpected diff beyond the function) and `yarn db:lint:sql` | ✅ (extend) | ⬜ pending |
| 219-04-T2, 219-09-T2, T3 | 04, 09 | 3, 5 | BRAND-01, BRAND-03 (pre-launch) | T-219-05 | frontend reads the branding subset for a closed project and applies the same read-side drop | unit + E2E | `yarn workspace @openvaa/frontend test:unit -- supabaseDataProvider`; `--project perm-closed-project` (`perm-closed-project.spec.ts` asserts the contestant and admin logins branded for anon on a project not open to voters) | ❌ W0 | ⬜ pending |
| 219-07-T1 | 07 | 4 | BRAND-03 | — | N/A | component (RED→GREEN) | `yarn workspace @openvaa/frontend test:unit -- AppLogo` (`<picture>` with a dark `source` when `urlDark` exists, plain `<img>` otherwise, no `darkMode` import) | ❌ W0 | ⬜ pending |
| 219-06-T3, 219-07-T4 | 06, 07 | 4 | BRAND-03, BRAND-07 | — | N/A | E2E regression | `--project perm-closed-project` once per plan (its closure, every leaf, includes `voter-dark-mode`, `admin-access`, `a11y-smoke`, `contestant-a11y-scan`, `voter-results-redraw`) | ✅ | ⬜ pending |
| 219-05-T1 | 05 | 3 | BRAND-02 | T-219-03 | woff2 reader checks the `wOF2` signature and bounds; errors name the file; weighted `xWidthAvg`; variable detection | unit (RED→GREEN) | `yarn workspace @openvaa/dev-seed test:unit -- readWoff2Metrics` | ❌ W0 | ⬜ pending |
| 219-08-T1, T2 | 08 | 4 | BRAND-04, BRAND-07 | T-219-04 | dev-seed writer refuses an invalid branded template before any write; branded template passes `deriveTheme` | unit | `yarn workspace @openvaa/dev-seed test:unit -- writer`; `--project perm-closed-project` (every setup runs the writer) | ✅ (extend) | ⬜ pending |
| 219-09-T1, T3 | 09 | 5 | BRAND-01 | — | N/A | E2E (JS off) | `--project perm-branding`: brand vars, `--line-color`, `--font-base`, header background, `theme-color` (from `header.background`) and logo `currentSrc`, in light and born-dark, before any script runs; same after hydration and one client navigation | ❌ W0 | ⬜ pending |
| 219-09-T1, T3 | 09 | 5 | BRAND-02 | T-219-02 | font loads from the storage URL, preloaded once; no request to any host but the app origin and the Supabase URL | E2E | `--project perm-branding` | ❌ W0 | ⬜ pending |
| 219-09-T1, T3 | 09 | 5 | BRAND-03 | — | N/A | E2E | `--project perm-branding` (favicon href and poster `picture source` per scheme) | ❌ W0 | ⬜ pending |
| 219-09-T1, T3 | 09 | 5 | BRAND-07 | — | N/A | E2E (axe) | `--project perm-branding`: `assertAxeScan` 0 violations on the branded route table, light and born-dark, with `assertDarkThemeApplied` (shared scan core only) | ❌ W0 | ⬜ pending |
| 219-10-T2 | 10 | 6 | BRAND-07 | — | N/A | visual | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/219-10-visual-check` (default baselines unchanged) | ✅ | ⬜ pending |
| 219-10-T3 | 10 | 6 | BRAND-01..04, BRAND-07 | — | N/A | full E2E | full run, plan-04 baseline (`221-full`, expected 1041) + summed deltas | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Threat refs (from `219-RESEARCH.md` § Security Domain): T-219-01 CSS/HTML injection via stored branding (`</style>`, `url()` breakout); T-219-02 third-party tracking via font URL; T-219-03 malformed font crashing the seed or reader; T-219-04 illegible palette accepted on write; T-219-05 writes bypassing the app validator (accepted residual, dropped on read); T-219-06 the widened `get_public_app_settings` disclosing more than the branding subset to anon.

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/utils/color/projectThemeCss.test.ts` — BRAND-01
- [ ] `ProjectTheme` component SSR test — BRAND-01
- [ ] `packages/app-shared/src/settings/theme/validateCustomization.test.ts`, `fontFallback.test.ts` — BRAND-02, BRAND-04
- [ ] `packages/dev-seed/tests/fonts/readWoff2Metrics.test.ts` (fixture: a copy of a vendored Inter woff2, with `OFL.txt`) — BRAND-02
- [ ] `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte.test.ts` — BRAND-03
- [ ] New appended migration extending `get_public_app_settings`, and its cases in `38-get-public-app-settings.test.sql` — pre-launch branding
- [ ] `tests/tests/setup/perm/perm-branding.{setup,teardown}.ts`, `tests/tests/specs/perm/perm-branding.spec.ts`, the `PERM_CHAIN` entry, the `perm-branding` dev-seed template (Inter bytes under a new family name), and `e2e/base` declaring `customization: {}` — BRAND-07

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Hosted Supabase Storage sends `Access-Control-Allow-Origin` on public font GETs | BRAND-02 (assumption A1) | needs a staging Supabase public object, possibly unreachable from this session | Spike Q3: `curl -I -H 'Origin: <app origin>'` a staging public object; if unreachable, record it as a deploy-time item in `yarn test:e2e:deployed` |
| Dark favicon in Safari | BRAND-03 (assumption A5) | Safari ignores `media` on icons; not testable in Chromium | Accepted per D-05 (light asset in both schemes); note it in the docs |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 90s (unit)
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
