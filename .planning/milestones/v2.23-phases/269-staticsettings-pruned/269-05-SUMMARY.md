---
phase: 269-staticsettings-pruned
plan: 05
subsystem: orchestrator (gates, targeted-run record, full E2E run, planning records)
tags: [static-settings, e2e, full-run, round-close]
requires: [269-01, 269-02, 269-03, 269-04]
provides:
  - round 1 of Phase 269 closed on `tests/e2e-runs/269-full` (1127/1127) and `269-full-consent-free` (7/7) at `2074bfa86`
  - STATIC-02, STATIC-03, STATIC-06 complete; STATIC-04/05 held on v2.20 BRAND-01/02, the phase open
affects: [270, 269-06+]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/269-staticsettings-pruned/269-05-SUMMARY.md
  modified:
    - .planning/workstreams/multi-tenant/ROADMAP.md
    - .planning/workstreams/multi-tenant/STATE.md
    - .planning/workstreams/multi-tenant/REQUIREMENTS.md
decisions:
  - "The full run was made on the tip with no code change in this plan; no red test was found, so no fix commit and no second full run."
  - "The hand-over names `apps/frontend/vite.settingsTheme.ts`: the plan's `vite.instanceTheme.ts` does not exist; `settingsTheme` (wired in `vite.config.ts` with `staticSettings`) is the compiled per-instance theme."
metrics:
  duration: ~100 min (74 of them the full run)
  completed: 2026-12-17
---

# Phase 269 Plan 05: round 1 closed on `269-full`; STATIC-04/05 held

Round 1 of Phase 269 is closed. Every gate is green on the tip `2074bfa86`. The nine targeted runs of 269-01..03 are on record, each green, not void and made on its plan's last code commit. `tests/e2e-runs/269-full` passed 1127/1127 with every project's count equal to `restack/E2E-EXPECTED.json` and every title equal to `268-full` (delta 0). `269-full-consent-free` passed 7/7. STATIC-02, STATIC-03 and STATIC-06 are complete. STATIC-04 and STATIC-05 are held on v2.20 BRAND-01/02, so the phase stays open.

## Tip and baseline

- **Tip:** `2074bfa86` (`docs(269-04): complete the static-settings docs plan`), equal to `origin/feat/multi-tenant-foundations` when the runs were made. Worktree clean.
- **Baseline:** `tests/e2e-runs/268-full`, 1127/1127 at `059a87b35`, and `restack/E2E-EXPECTED.json` (142 projects, `"total": 1127`). Phase start `caae60930`.
- **BRAND-01/02:** `git merge-base --is-ancestor 4551e4e61 HEAD` exits 1. They are still not in this branch's history (re-checked 2026-12-17).

## Task 1: gates on the tip

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (14/14 tasks) |
| `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` | exit 0 (27/27 tasks; `tests/` 555, infra 1073) |
| `yarn lint:check` | exit 0 (includes hosted-settings parity, project-scoped queries, comment hygiene) |
| `yarn format:check` | exit 0 |
| `yarn typecheck` | exit 0 |
| `yarn workspace @openvaa/frontend typecheck` | 0 errors, 0 warnings (4384 files) |
| `yarn assert:migrations-frozen` | exit 0 (43 migrations in the manifest; frozen files match) |
| `git diff --name-only caae60930..HEAD -- apps/supabase/supabase/migrations` | empty: no migration added |

The plan names no other database gate (no migration changed). The `.env` publishable and secret keys matched `supabase status -o env` before the runs.

### Targeted-run record (9 runs)

Judged mechanically from each run directory's `exit`, `head`, `VOID-host-suspend.txt` and `results.json`, against `268-full` per project (count and title set).

| Plan | Run dir | Head (= plan's last code commit) | Exit | Void | expected / unexpected / skipped / flaky | Project (baseline) | Delta | Titles = `268-full` |
|---|---|---|---|---|---|---|---|---|
| 01 | `269-01-voter-journey` | `009850ade` | 0 | no | 5 / 0 / 0 / 0 | voter-journey 3 (3) | 0 | yes |
| 01 | `269-01-cold-entry-dataroot` | `009850ade` | 0 | no | 7 / 0 / 0 / 0 | cold-entry-dataroot 5 (5) | 0 | yes |
| 01 | `269-01-cold-entry-dataroot-contestant` | `009850ade` | 0 | no | 5 / 0 / 0 / 0 | cold-entry-dataroot-contestant 1 (1) | 0 | yes |
| 01 | `269-01-admin-questions` | `009850ade` | 0 | no | 68 / 0 / 0 / 0 | admin-questions 66 (66) | 0 | yes |
| 02 | `269-02-a11y-smoke` | `a5f05d889` | 0 | no | 28 / 0 / 0 / 0 | a11y-smoke 26 (26) | 0 | yes |
| 02 | `269-02-voter-dark-mode` | `a5f05d889` | 0 | no | 3 / 0 / 0 / 0 | voter-dark-mode 1 (1) | 0 | yes |
| 02 | `269-02-admin-a11y-scan` | `a5f05d889` | 0 | no | 20 / 0 / 0 / 0 | admin-a11y-scan 18 (18) | 0 | yes |
| 02 | `269-02-contestant-entry-phone` | `a5f05d889` | 0 | no | 118 / 0 / 0 / 0 | contestant-entry-phone 67 (67) | 0 | yes |
| 03 | `269-03-admin-a11y-scan` | `0e3122f08` | 0 | no | 20 / 0 / 0 / 0 | admin-a11y-scan 18 (18) | 0 | yes |

The dependency projects in each run also equal `268-full` in count and titles. 269-04 is docs only and made no run. Each seen-red control (unit level; no E2E test was added or rewritten) is recorded in its plan's SUMMARY and was reverted there.

## Task 2: the full runs

| Run dir | Command | Head | Exit | Void | expected / unexpected / skipped / flaky | Duration | Judgement |
|---|---|---|---|---|---|---|---|
| `tests/e2e-runs/269-full` | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/269-full --no-db-reset --no-watch` | `2074bfa86` | 0 (wrapper-exit 0) | no | 1127 / 0 / 0 / 0 | 74.2 min | every one of the 141 projects equal to `E2E-EXPECTED.json`, none missing; titles equal to `268-full` per project; preflight passed; restore green (db stop/start, four Edge Functions answer OPTIONS 200) |
| `tests/e2e-runs/269-full-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/269-full-consent-free --no-db-reset --no-watch --project analytics-consent-free` | `2074bfa86` | 0 | no | 7 / 0 / 0 / 0 | 48 s | titles equal to `268-full-consent-free` |

Phase delta against `268-full`: 0 (summed plan deltas 0 + 0 + 0 + 0). No test "did not run". No E2E run was made concurrently with another.

## Task 3: records

- **REQUIREMENTS:** STATIC-02, STATIC-03 and STATIC-06 `[x]`, each with one line naming its plans. Traceability rows are Complete. STATIC-04 and STATIC-05 are `[ ]`, and their rows read `Pending (held on v2.20 BRAND-01/02)`.
- **ROADMAP:** plans 269-01 to 269-05 are ticked. The progress row reads `5/TBD` and "Round 1 complete (STATIC-02/03/06); STATIC-04/05 held on v2.20 BRAND-01/02". Phase 269 itself stays `[ ]`.
- **STATE:** edited by hand. `stopped_at` and Status say round 1 of Phase 269 is complete, the last full run is `269-full`, the next step is phase verification of round 1 followed by Phase 270, and STATIC-04/05 wait for v2.20.

## Operator round as applied

`269-OPERATOR-ROUND.md` had no ticked box, so every item was read at its ★ (269-01). Q1: the application tier refuses locales, with no migration (269-03). Q2: `publisherLogo` removed now (269-02). Q3: a named build error for `dataAdapter`/`publisherLogo` (269-01/02). Q4: `SUPABASE_PAGE_SIZE` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts` (269-01). Q5: both the unit test and the repointed guard and probe (269-01). Q6: STATIC-04/05 held. Q7: full run now (this plan). No stop box applied.

## Hand-overs

- **To the STATIC-04/05 round (269-06 onward, after a rebase brings v2.20 BRAND-01/02):** these are the compiled per-instance theme and font to replace with per-request ones, with the static values as defaults:
  - `apps/frontend/vite.settingsTheme.ts`, wired in `apps/frontend/vite.config.ts` with `staticSettings`. The plan and `269-CONTEXT.md` call it `vite.instanceTheme.ts`, but no file has that name.
  - the `+layout.svelte` font link (`staticSettings.font?.url`, `apps/frontend/src/routes/+layout.svelte:236–247`);
  - the two `theme-color` metas (`staticSettings.colors.{light,dark}['base-300']`).
  - The AUDIT § 4 per-request theme check also belongs to that round, which closes on its own full run.
- **To Phase 270:** unchanged from 268, in STATE (`MailSettings.locales`, `resolveMailLocale`, `senderName`/`adminContact`).
- **Last full run** for later plans' deltas: `tests/e2e-runs/269-full`, 1127 at `2074bfa86`.

## Pending operator review (consolidated)

This list gathers every item that the 269 SUMMARYs and STATE mark for the operator. Each item is reversible. None adds a migration.

**Phase 269**

1. **Operator round (all items):** `269-OPERATOR-ROUND.md` Q1–Q7 were unanswered and applied at ★ (see above). A different answer is a located edit in the plan named in each item. Q1's alternative (a database-side pool) and Q6's alternative (port BRAND-01/02) are **stop** items.
2. **269-01:**
   - `scripts/assert-project-scoped-queries.mjs` `GUARDED_SOURCES` gained `pageSize.ts`. That file is outside the plan's files, but the adapter-directory census requires the entry.
   - The guard's `max_rows` reason was rewritten, because it said the frontend does not paginate.
   - `pageSize.parity.test.ts` reads `[api] max_rows` by its own line read instead of importing `scripts/lib/config-toml.mjs`, an untyped module that fails under svelte-check.
   - The readers import `../pageSize` without `.ts`, matching their other relative imports.
3. **269-02:**
   - The `publisherLogo` refusal says the logo is "stored per project" and names no Admin App page, because no admin UI writes `publisherLogo` on this branch.
   - The schema test's removed unknown-key cases were replaced by `admin` and `appVersion` cases.
   - The `appVersion` run-time pin asserts rejection by the strict stored schema.
   - STATIC-02 was left Pending until 269-04 documented `appVersion` as deployment-wide.
4. **269-03:** the integration file's header item 2 was reworded to match case 2's new title. The plan named only the title and one comment line.
5. **269-04:**
   - `colors`/`font` are documented as "deployment-wide (compiled)", with one sentence saying per-project colours and fonts are not available in this release. The must_haves line said "will override", but the docs describe only what the tree does.
   - The AppLogo page was regenerated through `yarn workspace @openvaa/docs generate:docs`, because `yarn docs:components` writes only to the gitignored `.temp`. The regenerated route map was restored.
   - The overlay layout example drops `instance/static/images/logo.svg`.
   - "What cannot be overlaid" names the page size instead of `dataAdapter`.
   - Three more pages were edited beyond the listed changes: the static-settings page's extra paragraph, the `invalid-locales` row in `apps/frontend/src/lib/api/README.md` and the hosted-settings `must agree` note.
6. **269-05 (this plan):** the hand-over names `vite.settingsTheme.ts` instead of the plan's `vite.instanceTheme.ts`.

**Still pending from earlier phases (in STATE; unchanged by this round)**

7. **Phase 268:** the eight items in `268-13-SUMMARY.md` § Pending operator review:
   - 268-05 `buildRoute` `rootPath`;
   - 268-07 `EntityFieldsForm` locales from the context;
   - 268-08 `toDataObject` fifth parameter;
   - 268-09 commit layout;
   - 268-10 writer type and import through `#lib/api/adminWriter.ts`, and the extra targeted run;
   - 268-11 spec mode, `data-locales` order, `/fi`, the `send-email` path, `/en` admin pages, the pre-clear;
   - 268-12 instance README wording, launch-check form, two extra docs pages;
   - 268-13 the wording of four corrected comments.
8. **Phase 261:** `GLOBAL-CONTESTANT-USERS.md` (IDP-01), operator review pending.
9. **Phase 260:** plan 02 waits on the operator's choice of what Phase 267 moves (CFG-01 priorities).
10. STATE also lists operator touchpoints for 264, 272 and 274, as noted in `268-13-SUMMARY.md`. They are not decisions of this round.

## Deviations from Plan

- **[Rule 1 - wrong reference] The theme hand-over file name.** The plan names `vite.instanceTheme.ts`. The file is `apps/frontend/vite.settingsTheme.ts`, and the SUMMARY and STATE name the real file. No code change.

Otherwise the plan was executed as written. No code commit was needed.

## Known Stubs

None.

## Threat Flags

None. T-269-08 is mitigated: exit, void marker, per-project counts and title sets were checked by a script for every run listed.

## Self-Check: PASSED

- FOUND: `tests/e2e-runs/269-full` (exit 0, no VOID marker, 1127/0/0/0, head `2074bfa86`)
- FOUND: `tests/e2e-runs/269-full-consent-free` (exit 0, no VOID marker, 7/0/0/0)
- FOUND: the nine targeted run dirs (exit 0, no VOID marker)
- The plan's Task 1, Task 2 and Task 3 automated verifies pass.
