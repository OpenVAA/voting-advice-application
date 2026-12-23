---
phase: 268-per-project-locale-subsets
plan: 13
subsystem: e2e-evidence
tags: [e2e, migration-number, phase-close]
requirements-completed: [TEN-05]
completed: 2026-12-17
---

# Phase 268 Plan 13: the phase-closing proof (orchestrator)

**`268-full` is 1127/1127 on the integrated tip `059a87b35`, every per-project count equal to `restack/E2E-EXPECTED.json` and every title equal to `268-11b-perm-locale-subset`; against `268-08-perm-closed-project` the only change is `perm-locale-subset` +6. `268-full-consent-free` is 7/7 (5 in `analytics-consent-free`).**

## Step 0: the deferred comments

Plan 268-12 deferred four stale code comments (`deferred-items.md`). Each was checked against the code and corrected, comments only, in `059a87b35` `fix(268-13): stale locale-routing comments follow per-project defaults`:

- `infra/scripts/bootstrap.sql:37` and `infra/scripts/bootstrap-project.sql:24`: `BOOTSTRAP_DEFAULT_LOCALE` no longer "must equal the instance's default locale" and nothing refuses to start. The comment now says the default is any supported locale the project offers, that a default it does not offer is served as the instance default or the first offered locale (`effectiveProjectLocales`), and that `public.set_project_locales` changes it after creation.
- `apps/frontend/scripts/i18n/instanceMessages.ts:19,36`: the deployment default becomes Paraglide's base locale (the messages' fallback and the locale outside a request); each project's own default is served unprefixed by the `custom-project` strategy.
- `apps/supabase/supabase/config.toml:193`: the unprefixed form of `/auth/confirm` is the project's default locale.

`deferred-items.md` marks them done. No served behaviour changed, so no targeted run belongs to this commit; `268-full` covers the tip that holds it.

## Tip and preconditions

- Tip: `059a87b35b217c8cdb1ae10284c444f6e5b2c569` (plans 01 to 12 and Step 0). The tip did not move during the plan.
- `yarn install --immutable`, `yarn build`, `openvaa-stack-up`: exit 0. `.env` `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` equal `supabase status -o env`.
- `single` mode: `grep -E "^(PROJECT_RESOLUTION|DEPLOYMENT_HOSTS|HOST_HEADER)=" .env` printed nothing.

## Migration number

`ls apps/supabase/supabase/migrations/` on the tip ends `00038_tenancy_data_model`, `00039_feedback_refused_when_archived`, `00040_authority_queue_and_audit`, `00041_per_project_settings`, `00042_per_project_locales`. `00042_per_project_locales.sql` is the only migration after `00041` added since this phase began, so no renumbering on this branch.

**Hand-over for the next rebase (not done now).** `origin/feat/admin-content-editing` (v2.21, this branch's PR base, at `fbafae205`) has moved past the merge base `f297d2c68` and adds:

| Base adds | Clashes on this branch with |
|---|---|
| `migrations/00038_question_order_keys_finite.sql` | `00038_tenancy_data_model.sql` |
| `migrations/00039_admin_import_questions.sql` | `00039_feedback_refused_when_archived.sql` |
| `tests/database/84-admin-import-questions.test.sql` | `84-project-domains.test.sql` |
| `tests/database/83-admin-reorder-questions.test.sql` (modified) | none by name; re-run after the rebase |

At the rebase onto it, this workstream's migrations `00038`–`00042` become `00040`–`00044` (with their manifest lines) and pgTAP `84`–`95` become `85`–`96`, as the 2026-12-15 restack did.

## Database gates (fresh reset, before any E2E run)

| Gate | Result |
|---|---|
| `yarn db:reset` | exit 0 |
| `yarn workspace @openvaa/supabase test:db` | PASS, 103 files, 4850 tests |
| `yarn check:schema-equivalence` | EQUAL (24 s) |
| `yarn assert:migrations-frozen` | 42 migrations match the manifest |
| `yarn db:lint:sql` | exit 0; 0 errors, 3 warnings (the advisor's existing "foreign keys without indexes" notice) |

## Unit, lint and Edge gates

| Gate | Result |
|---|---|
| `yarn test:unit` (`DENO_CERT=/root/.ccr/ca-bundle.crt`) | exit 0, 27/27 tasks; frontend 534 files, 14261 passed, 51 skipped |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/supabase test:unit` | exit 0, 43 files, 1828 tests |
| `yarn workspace @openvaa/supabase typecheck` (Deno check) | exit 0 |

## Targeted runs of plans 01 to 12

Every directory below exists, has `exit` 0, no `VOID-host-suspend.txt` and `no_deps=0`; each `head` equals its plan's last code commit. Deltas are against the last full run before the plan (`restack/E2E-EXPECTED.json`), titles pinned as each plan's SUMMARY records.

| Plan | Last code commit | Run | Stats (exp/unexp/skip/flaky) | Delta |
|---|---|---|---|---|
| 01 | `d18ab28c3` | none: new pure exports, no served change (files: `lib/i18n/*` and tests) | | 0 |
| 02 | `1b8dc1534` | `268-02-candidate-mail` | 5/0/0/0 | 0 |
| 02 | | `268-02-invitation-contract` | 18/0/0/0 | 0 |
| 02 | | `268-02-perm-localisation-positive` | 522/0/0/0 | 0 |
| 03 | `4fc3bd9a5` | `268-03-perm-closed-project` (whole suite) | 1125/0/0/0 | 0 |
| 04 | `8a38eecfa` | `268-04c-perm-closed-project` (whole suite) | 1121/0/0/0 | −4 in `perm-contestant-nominations` (operator decision of 2026-12-16) |
| 05 | `dc5ec46f8` | `268-05b-perm-closed-project` (whole suite) | 1121/0/0/0 | 0 |
| 06 | `2d774902c` | `268-06-admin-questions` | 68/0/0/0 | 0 |
| 06 | | `268-06-admin-a11y-scan` | 20/0/0/0 | 0 |
| 07 | `6147fce8b` | `268-07-admin-contestants` | 49/0/0/0 | 0 |
| 07 | | `268-07-admin-nomination-review` | 49/0/0/0 | 0 |
| 07 | | `268-07-admin-a11y-scan` | 20/0/0/0 | 0 |
| 07 | | `268-07-contestant-identity-provider-b` | 984/0/0/0 | 0 |
| 07 | | `268-07-bank-auth` | 16/0/0/0 | 0 |
| 08 | `163f3dbb1` | `268-08-perm-closed-project` (whole suite) | 1121/0/0/0 | 0 |
| 09 | `6888256d9` | `268-09-candidate-mail` | 5/0/0/0 | 0 |
| 09 | | `268-09-invitation-contract` | 18/0/0/0 | 0 |
| 09 | | `268-09-contestant-password-recovery` | 8/0/0/0 | 0 |
| 09 | | `268-09-perm-localisation-positive` | 522/0/0/0 | 0 |
| 09 | | `268-09-admin-nomination-review` | 49/0/0/0 | 0 |
| 09 | | `268-09-admin-contestants` | 49/0/0/0 | 0 |
| 09 | | `268-09-contestant-journey` | 7/0/0/0 | 0 |
| 10 | `fb7f6eded` | `268-10-admin-a11y-scan` (not required by the plan) | 20/0/0/0 | 0 |
| 11 | `256c0393a` | `268-11b-perm-locale-subset` (whole suite) | 1127/0/0/0 | +6 in `perm-locale-subset` |
| 12 | none (docs only) | none: no served change | | 0 |

**Red, interrupted or iteration directories, none counted as evidence:**

| Run | Exit | Why it is not evidence |
|---|---|---|
| `268-04-perm-closed-project` | 1 | red (597/1/527 did not run): French label test vs P5 redirect; fixed in `95308303c` |
| `268-04b-perm-closed-project` | 1 | red (966/4/155): `locales:` da/et/fr/lb; fixed in `8a38eecfa` |
| `268-04-control-multiword-label-red` | 1 | seen-red control (179.1 row fix reverted locally, never committed) |
| `268-05-perm-closed-project` | 130 | red, interrupted (`/sv/` sign-in redirected unprefixed); fixed in `dc5ec46f8` |
| `268-07-contestant-identity-provider` | 143 | killed by a container restart, no `results.json`; `-b` replaces it |
| `268-11-perm-locale-subset` | 1 | red (1126/1): identity-provider dataset gave a second election; fixed in `256c0393a` |
| `268-11-red-control`, `268-11-green-no-deps`, `268-11-green-no-deps-2`, `268-11-guard-red-no-deps`, `268-11-guard-green-no-deps` | 1/1/0/1/0 | `no_deps=1` iterations; `grep -l '^no_deps=1' tests/e2e-runs/268-*/env-posture.txt` lists exactly these five, all plan 268-11 (the plan text named two; the guard runs are the other three) |

**Seen-red controls (each reverted):**

| Plan | Control | Reverted |
|---|---|---|
| 02 | `set_project_locales` without its `user_can` check (pgTAP 95 red at 11–16, 18, 21) | `yarn db:reset` |
| 02 | key-stripping writer (pgTAP 95 red at 36, hide-not-delete) | `yarn db:reset` |
| 03 | `readerOfRequest` reading project A for every request (interleave case red) | file restored |
| 04 | server strategy without its `scope.locales` guard; handle ignoring `locals`; `renderHtmlRoot` without `isLocale` | each reverted |
| 04 | 179.1 row fix reverted (`268-04-control-multiword-label-red`) | never committed |
| 05 | planted Paraglide `localizeHref` import in `buildRoute.ts` (guard red) | `git checkout` |
| 06 | key-dropping `mergeLocalizedField` | `git checkout` |
| 07 | key-dropping `mergeLocalizedField`; `isBoundedName` ignoring the list | each reverted |
| 08 | provider diff removed (case red) | diff re-applied |
| 10 | wrong RPC name `set_project_localez` (live case 11 red); never-forgetting stub | each reverted |
| 11 | `createProjectLocalesReader` answering null (`268-11-red-control`, 6/6 red); planted stray election (`268-11-guard-red-no-deps`) | `git checkout`; planted rows removed |

**N = 6**, all in `perm-locale-subset` (plan 268-11).

## Fixture check

Commits of this phase that change a spec, fixture or template: `95308303c` and `8a38eecfa` (268-04, the operator's 2026-12-16 decision: E2E tests use offered languages only; one retitle, −4 tests) and the 268-11 commits adding `perm-locale-subset` (+6). No other phase merged onto the branch since `268-11b`; Phase 265's delta is 0.

## The phase-closing full run

| Run | Head | Exit | Void | Expected / unexpected / skipped / flaky | Baseline | Delta |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/268-full` | `059a87b35` | 0 | no | 1127 / 0 / 0 / 0 | `268-11b-perm-locale-subset` 1127 at `256c0393a` | 0, titles equal |
| | | | | | `268-08-perm-closed-project` 1121 at `163f3dbb1` | +6 in `perm-locale-subset` only; no title missing |
| `tests/e2e-runs/268-full-consent-free` | `059a87b35` | 0 | no | 7 / 0 / 0 / 0 (5 in `analytics-consent-free`, plus its setup and teardown) | `267-full-consent-free` 7 | 0 |

- `268-full` started 07:22:38Z on a quiet host (load average 0.08 one minute before), ran 73 minutes with 3 workers and no retries, heartbeat max late 108 ms; preflight 1 success, 0 failures; Playwright exit 0; restore ok. No test failed and none did not run.
- Per project, every one of the 141 projects equals `restack/E2E-EXPECTED.json` (sum 1127 = its `total`). Titles, compared as (project, title) multisets, equal `268-11b-perm-locale-subset` exactly.
- **Summed deltas.** Against the last full run before the phase (`restack-mt-full` / `265-review-full`, 1125): Phase 265 0, Phase 268 −4 (`perm-contestant-nominations`, plan 268-04, operator decision) and +6 (`perm-locale-subset`, N), so 1125 − 4 + 6 = 1127. No other phase merged.
- After run 1, every project (the E2E project `…00e2`, the default project and `…05c1`) answers `project_locale_settings` = `{"locales": null, "defaultLocale": "en"}`.
- `268-full-consent-free` ran 55 s, exit 0, restore ok.

## Operator round as applied

All ★ (`268-OPERATOR-ROUND.md`: Q1–Q8, P1–P6). Operator decision of 2026-12-16 recorded in STATE: compiled-but-unoffered locales (da, et, fr, lb) redirect to the project default (P5 ★), and E2E tests use only offered languages (`perm-contestant-nominations` 160).

## Hand-overs

- **Next rebase onto `origin/feat/admin-content-editing`:** migrations `00038`–`00042` → `00040`–`00044` and pgTAP `84`–`95` → `85`–`96` (see Migration number).
- **Phase 269:** `effectiveProjectLocales` already treats `supportedLocales` as the pool and drops stored entries outside it, logged once per project; STATIC-06 adds the SQL refusal and the overlay docs.
- **Phase 270:** `MailSettings.locales` and `resolveMailLocale(input, settings)` are in `_shared/mailTemplates.ts` beside the members 270 adds to `parseMailSettings` (`senderName`, `adminContact`).
- **Phase 271:** the i18n context's `locales` is fixed at init (P4), so the project switcher should reload the document.
- **Phase 273:** the locale memo is keyed by `locals.projectId`, so a two-host E2E can assert two projects' defaults at `/`.
- **Downstream SEAM-01:** `setProjectLocalesAndRefresh` (`#lib/server/i18n/setProjectLocales.ts`) is the call an Admin App subset page makes.

## Pending operator review (consolidated)

Every item the phase's SUMMARYs and STATE mark for the operator, in one place. Each is reversible.

1. **268-05:** `buildRoute` drops the leading `.`/`..` segments of SvelteKit's relative server `resolve` output (`rootPath`) before localizing. Alternatives: `kit.paths.relative = false`, or the dot-segment handling in `routing.ts`. Any new caller of the app's `localizeHref` with a `resolve` result must do the same.
2. **268-07:** `EntityFieldsForm` reads the offered locales from the app context rather than from a new `locales` prop.
3. **268-08:** `toDataObject(row, locale, defaultLocale, additionalLocalizedFields = [], locales?)`: `locales` is the fifth positional parameter (the plan named it fourth; that slot was taken). Note: a stored regional key (`en-GB` with only `en` offered) is no longer reached by the soft match under a subset.
4. **268-09:** commit layout: the five one-line `resolveMailLocale` call-site changes are in Task 1's `ed12494d1` (so it passes Deno check); Task 2's `6888256d9` holds the site tests.
5. **268-10:** the helper types the writer as `Pick<ReturnType<typeof createAdminWriter>, 'setProjectLocales'>` and imports `SetProjectLocalesOutcome` through `#lib/api/adminWriter.ts` (`no-restricted-imports` bans the adapter path the plan named); the adapter-guide sentence follows the `SupabaseAdminWriter` bullet; one targeted run `268-10-admin-a11y-scan` made though the plan named none.
6. **268-11:** the spec runs in Playwright's default mode, not `serial`; `data-locales` asserted in pool order (`en,fi`, Q7 ★), not the plan's literal `fi,en`; the default's prefix requested as `/fi` (SvelteKit's trailing-slash 308 answers `/fi/` first); criterion 3's mail sent through `send-email` by the spec's project admin; admin pages driven under `/en/…`; `beforeAll` pre-clears `test-`, `e2e-perm-` and `e2e-bankauth-` and asserts the template's election is the project's only one.
7. **268-12:** `instance/README.md` describes the static default as the messages' fallback and the locale served while a project's locales are unknown, not as "a new project's default"; the launch check reads the whole HTML root (`curl -sL <site>/ | grep -o '<html[^>]*>'`); two docs pages beyond the plan's list corrected (frontend routing, the generated LanguageSelection page).
8. **268-13 (this plan):** the wording of the four corrected comments (Step 0).

Decided, not pending: the 268-04 test changes (operator, 2026-12-16). Outside Phase 268, STATE still lists operator touchpoints for 260 (CFG-01 priorities, plan 02's choice), 261 (IDP-01 review), 264, 272 and 274.

## Self-Check: PASSED

`tests/e2e-runs/268-full`, `268-full-consent-free` and every targeted run listed exist with the stated exit; commit `059a87b35` exists; the plan's automated verify passed.
