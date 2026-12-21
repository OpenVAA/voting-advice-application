---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 04
subsystem: close
tags: [gates, database-skill, terraform, downstream, listings, multi-tenant]
requires: [274-03]
provides:
  - the database skill's headline counts measured on a fresh reset at the tip
  - CLOSE-03 static evidence (Terraform single-mode cases, the downstream overlay build)
  - the gates head bccd5690b, every gate green on it
  - the close's expectations (default listing, per-project counts, opt-in listings, title reference)
affects: [274-05, 274-06, 274-07]
key-files:
  modified:
    - .claude/skills/database/SKILL.md
    - infra/modules/frontend-service/tests/frontend_service.tftest.hcl
  created:
    - .planning/workstreams/multi-tenant/phases/274-multi-tenant-sign-off-upgrade-proof-and-docs/274-04-SUMMARY.md
decisions:
  - The database skill's description counts the whole schema (30 tables), Backend Overview splits it (25 public, 5 private); the applied private count after a pgTAP run (6, the test-only witness table) is recorded in the Freshness entry only
  - Terraform providers came from a filesystem mirror whose zips equal the zh hashes of tracked lock files, because the proxy refuses registry.terraform.io
metrics:
  started: 2026-12-21T21:01Z
  completed: 2026-12-21
  duration: about 25 min
  tasks: 3
  files: 3
---

# Phase 274 Plan 04: database skill counts, CLOSE-03 static evidence, gates and the close's expectations Summary

The `database` skill's headline counts now equal what its Freshness Record commands measure on a freshly reset database (30 tables, 116 policies, 108 pgTAP files planning 5147, 42 schema files, 5 functions). Terraform's single-mode module cases ran green with the checksum-verified 1.17.2 after a fix to three test counts the rebuild had broken. The tip builds unchanged with `deploy-nuortenvaalikone`'s overlay. Every gate is green on the **gates head `bccd5690b`**, and the default listing (1199 in 167 files), the per-project counts, the six opt-in listings and the title reference against `776c54572` are fixed before any close run.

## Gates head

**gates head: `bccd5690b`** (`git rev-parse --short HEAD` when the gates ran; branch `feat/multi-tenant-foundations`). The only commit after it is this SUMMARY's (`.planning/` only). 274-06 checks that nothing outside `.planning/` and `CLAUDE.md` has been committed since `bccd5690b`.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `f6130a93a` | docs(274-04): the database skill's headline counts re-measured |
| 2 (fix) | `fdb7f2d47` | fix(274-04): the frontend-service test counts leave out the host-mode entries without a tenant zone |
| 2 | `bccd5690b` | docs(274-04): Terraform single-mode cases and the downstream overlay build recorded |
| 3 | (this commit) | docs(274-04): gates green on the final tip; the close's expectations fixed |

## Task 1: reset, pgTAP and the `database` skill

- Load before the reset: 1-minute 0.59. `yarn db:reset`: exit 0. `scripts/stack-slot.sh exec node_modules/.bin/supabase migration list --workdir apps/supabase`: `00001`–`00046` local and remote, **46 applied**.
- `yarn workspace @openvaa/supabase test:db`: exit 0, **`Files=108, Tests=5156`**, `Result: PASS`.
- Measured (each command and value is in the skill's new Freshness entry, dated 2026-12-21):

| Statement | Before (skill) | Measured | Command |
|---|---|---|---|
| tables, applied | 21 `public`, 5 `private` | 25 `public`, 5 `private` (6 after a pgTAP run: `invitation_link_witness`, test-only) | `information_schema.tables`, `BASE TABLE`, per schema |
| `CREATE TABLE` in the schema files | (21-table) | 30 | `git grep -h "^CREATE TABLE" -- apps/supabase/supabase/schema \| wc -l` |
| policies | 108 (93 + 15) | 116 (101 `public` + 15 `storage`); 116 `CREATE POLICY` | `pg_policies` per schema; `git grep -h -E '^CREATE POLICY'` |
| `grant_permission` members | 23 | 23 (re-counted: 23 literals in `000-enums.sql`, 23 `pg_enum` rows); scopes 4, roles 2, `nomination_shape` 4 | `pg_enum` joined to `pg_type` |
| schema files | 35 | 42 | `git ls-files apps/supabase/supabase/schema \| wc -l` |
| pgTAP files, with a plan | 92, 91 | 108, 107 | `git ls-files '…/tests/database/*.test.sql' \| wc -l`; `git grep -L -E "^  plan \("` |
| planned assertions | 4142 | 5147 | `git grep -h -E "^  plan \("`, summed |
| pgTAP run | (none current) | `Files=108, Tests=5156`, PASS | `yarn workspace @openvaa/supabase test:db` |
| lines of the pgTAP files | 87,200 | 102,432 | `git ls-files … \| xargs cat \| wc -l` |
| Edge Functions | description 4, `:35` 5 | 5 | `ls apps/supabase/supabase/functions` |
| migrations | | 46 files, 46 applied | `git ls-files …/migrations \| wc -l`; `migration list` |

- Lines changed: `:3` (description: 30-table, 116 RLS policies, 23-member enum unchanged, **5** Edge Functions (was 4), 108 files planning 5147), `:13` (25 `public`, 5 `private`), `:20` (measured on 2026-12-21), `:27`, `:37-38`, `:39`. A dated entry "**Updated 2026-12-21** (Phase 274, plan 274-04)" was placed above the 2026-12-18 entry, in the table form, naming `00038`–`00046`; older entries are unchanged.
- Task verify chain: exit 0 (including `yarn format:check`). `.claude/scripts/audit-skill-drift.sh`: `database        OK    (synced as of 2026-12-21)`.


## Task 3: the gates, the numbers and the references

### Numbers since the phase start `0a33c32e9`

- `git diff --name-only 0a33c32e9..HEAD -- apps/supabase packages instance apps/frontend/src`: **empty**.
- `git diff --quiet 0a33c32e9..HEAD -- .planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json`: exit 0 (unchanged).
- `git diff --quiet -- apps/frontend/src tests/scripts`: exit 0.
- `git apply --check` of the eight 273 plants: all pass (`P1-root-load-cache`, `P2-locale-memo-unkeyed`, `P3-shared-i18n-scope`, `P4-admission-per-user`, `P5-page-project-cache`, `W1-single-mode-spawn`, `W2-other-project`, `W3-unmapped`).
- Files changed outside `.planning/` since the phase start: the two skills, `CLAUDE.md`, four docs pages, `infra/modules/frontend-service/tests/frontend_service.tftest.hcl` (this plan's fix), and the 274-02 tests files (`tests/README.md`, `tests/playwright.config.ts`, `tests/scripts/e2e-run.sh`, `tests/scripts/fixtures/support-throttle-clear.psql`, the `_scratch` README, the four moved specs, three `tests/tests/utils` files).

### Gates on `bccd5690b` (database as Task 1 left it: reset, 46 migrations, pgTAP run)

Run one after another, logs in `tmp/274-04-gates/`. Load at the start of the first: 1.02; at the start of the second batch: 3.77 (below 4).

| Gate | Exit | Result line |
|---|---|---|
| `yarn workspace @openvaa/supabase test:db` (Task 1, same database and tree for `apps/supabase`) | 0 | `Files=108, Tests=5156`, `Result: PASS` |
| `yarn build` | 0 | `Tasks: 14 successful, 14 total` |
| `yarn test:unit` | 0 | `Tasks: 27 successful, 27 total`; 948 test files passed, 0 failed; 21,956 tests passed, 0 failed, 52 skipped (frontend 51, repo-gates 1, the suites' own `skip`s). No known or inherited failure |
| `yarn lint:check` | 0 | ends `downstream_contract: 247 surface line(s) match …/downstream-contract/+page.md`; project-id-reads guard 0 violations over 1198 files |
| `yarn format:check` | 0 | `All matched files use Prettier code style!` |
| `yarn typecheck` | 0 | `Tasks: 25 successful, 25 total` |
| `yarn workspace @openvaa/frontend typecheck` | 0 | `COMPLETED 4914 FILES 0 ERRORS 0 WARNINGS 0 FILES_WITH_PROBLEMS` |
| `yarn typecheck:tests` | 0 | (`tsc -p tests/tsconfig.json --noEmit`, no output) |
| `yarn db:lint:sql` | 0 | `No schema errors found`; `census: policies examined: 116, tables partitioned: 24, permission members: 23`; `Summary: 0 error(s), 3 warning(s)`: the three unindexed foreign keys (`constituency_group_constituencies.constituency_id`, `election_constituency_groups.constituency_group_id`, `nominations.created_by`) every 270–273 record names as pre-existing |
| `yarn workspace @openvaa/docs build` | 0 | `Wrote site to "build"`, `✔ done` |
| `infra/scripts/terraform-checks.sh test-modules` (Task 2, Terraform 1.17.2) | 0 | frontend-service 59/59, pipeline-roles 23/23, supabase 34/34 |

### Listings (written before any close run; `tmp/274-04-list/`)

- `cd tests && npx playwright test --list --grep-invert @probe` → `tip-default.txt`: **`Total: 1199 tests in 167 files`** (sha256 `31695c3a…0c7e`). None of the six opt-in projects appears in it.
- Per project: 148 projects listed, 148 in `E2E-EXPECTED.json` (besides its `total` key, 1199); **every count equal**, no project outside the file:

| Project | Listed at the tip | `E2E-EXPECTED.json` | |
|---|---|---|---|
| `a11y-smoke` | 26 | 26 | = |
| `admin-a11y-scan` | 22 | 22 | = |
| `admin-access` | 19 | 19 | = |
| `admin-account-flows` | 25 | 25 | = |
| `admin-contestants` | 48 | 48 | = |
| `admin-nomination-review` | 48 | 48 | = |
| `admin-questions` | 101 | 101 | = |
| `auth-service-contract` | 8 | 8 | = |
| `auth-setup` | 2 | 2 | = |
| `bank-auth` | 14 | 14 | = |
| `candidate-mail` | 3 | 3 | = |
| `client-error-reporting` | 5 | 5 | = |
| `cold-entry-dataroot` | 5 | 5 | = |
| `cold-entry-dataroot-contestant` | 1 | 1 | = |
| `contestant-a11y-scan` | 46 | 46 | = |
| `contestant-code-registration` | 6 | 6 | = |
| `contestant-email-registration` | 17 | 17 | = |
| `contestant-entity-selection` | 48 | 48 | = |
| `contestant-entry-phone` | 67 | 67 | = |
| `contestant-entry-scan` | 45 | 45 | = |
| `contestant-identity-provider` | 34 | 34 | = |
| `contestant-identity-provider-matrix` | 14 | 14 | = |
| `contestant-journey` | 3 | 3 | = |
| `contestant-password-recovery` | 6 | 6 | = |
| `contestant-terms-gate-phone` | 2 | 2 | = |
| `data-setup-admin-auth` | 1 | 1 | = |
| `data-setup-base` | 1 | 1 | = |
| `data-setup-contestant-journey` | 1 | 1 | = |
| `data-setup-entity-selection` | 3 | 3 | = |
| `data-setup-identity-provider` | 1 | 1 | = |
| `data-setup-passwordless-session` | 1 | 1 | = |
| `data-setup-perm-1e1cg1co` | 1 | 1 | = |
| `data-setup-perm-2e-asymmetric` | 1 | 1 | = |
| `data-setup-perm-2e-shared` | 1 | 1 | = |
| `data-setup-perm-access-disable` | 1 | 1 | = |
| `data-setup-perm-analytics-tracking` | 1 | 1 | = |
| `data-setup-perm-answers-locked` | 1 | 1 | = |
| `data-setup-perm-candidate-editing` | 1 | 1 | = |
| `data-setup-perm-closed-project` | 1 | 1 | = |
| `data-setup-perm-contestant-nominations` | 1 | 1 | = |
| `data-setup-perm-disable-allow-open` | 1 | 1 | = |
| `data-setup-perm-disable-election-1co` | 1 | 1 | = |
| `data-setup-perm-disable-election-2co` | 1 | 1 | = |
| `data-setup-perm-disjoint-1co` | 1 | 1 | = |
| `data-setup-perm-header-show-help` | 1 | 1 | = |
| `data-setup-perm-hide-all-nominations` | 1 | 1 | = |
| `data-setup-perm-hide-category-tags` | 1 | 1 | = |
| `data-setup-perm-hide-election-tags` | 1 | 1 | = |
| `data-setup-perm-hide-hero` | 1 | 1 | = |
| `data-setup-perm-hide-if-missing-answers` | 1 | 1 | = |
| `data-setup-perm-interactive-info` | 1 | 1 | = |
| `data-setup-perm-localisation-positive` | 1 | 1 | = |
| `data-setup-perm-missing-nominations` | 1 | 1 | = |
| `data-setup-perm-not-located-2e2cg` | 1 | 1 | = |
| `data-setup-perm-org-matching` | 1 | 1 | = |
| `data-setup-perm-organization-editing` | 1 | 1 | = |
| `data-setup-perm-per-app-notifications` | 1 | 1 | = |
| `data-setup-perm-question-drafts` | 1 | 1 | = |
| `data-setup-perm-question-video` | 1 | 1 | = |
| `data-setup-perm-show-feedback-survey` | 1 | 1 | = |
| `data-setup-perm-startfromcg` | 1 | 1 | = |
| `data-setup-perm-unnominated-entities` | 1 | 1 | = |
| `data-teardown-admin-access` | 1 | 1 | = |
| `data-teardown-base` | 1 | 1 | = |
| `data-teardown-contestant-journey` | 1 | 1 | = |
| `data-teardown-entity-selection` | 1 | 1 | = |
| `data-teardown-identity-provider` | 1 | 1 | = |
| `data-teardown-passwordless-session` | 1 | 1 | = |
| `data-teardown-perm-1e1cg1co` | 1 | 1 | = |
| `data-teardown-perm-2e-asymmetric` | 1 | 1 | = |
| `data-teardown-perm-2e-shared` | 1 | 1 | = |
| `data-teardown-perm-access-disable` | 1 | 1 | = |
| `data-teardown-perm-analytics-tracking` | 1 | 1 | = |
| `data-teardown-perm-answers-locked` | 1 | 1 | = |
| `data-teardown-perm-candidate-editing` | 1 | 1 | = |
| `data-teardown-perm-closed-project` | 1 | 1 | = |
| `data-teardown-perm-contestant-nominations` | 1 | 1 | = |
| `data-teardown-perm-disable-allow-open` | 1 | 1 | = |
| `data-teardown-perm-disable-election-1co` | 1 | 1 | = |
| `data-teardown-perm-disable-election-2co` | 1 | 1 | = |
| `data-teardown-perm-disjoint-1co` | 1 | 1 | = |
| `data-teardown-perm-header-show-help` | 1 | 1 | = |
| `data-teardown-perm-hide-all-nominations` | 1 | 1 | = |
| `data-teardown-perm-hide-category-tags` | 1 | 1 | = |
| `data-teardown-perm-hide-election-tags` | 1 | 1 | = |
| `data-teardown-perm-hide-hero` | 1 | 1 | = |
| `data-teardown-perm-hide-if-missing-answers` | 1 | 1 | = |
| `data-teardown-perm-interactive-info` | 1 | 1 | = |
| `data-teardown-perm-localisation-positive` | 1 | 1 | = |
| `data-teardown-perm-missing-nominations` | 1 | 1 | = |
| `data-teardown-perm-not-located-2e2cg` | 1 | 1 | = |
| `data-teardown-perm-org-matching` | 1 | 1 | = |
| `data-teardown-perm-organization-editing` | 1 | 1 | = |
| `data-teardown-perm-per-app-notifications` | 1 | 1 | = |
| `data-teardown-perm-question-drafts` | 1 | 1 | = |
| `data-teardown-perm-question-video` | 1 | 1 | = |
| `data-teardown-perm-show-feedback-survey` | 1 | 1 | = |
| `data-teardown-perm-startfromcg` | 1 | 1 | = |
| `data-teardown-perm-unnominated-entities` | 1 | 1 | = |
| `eperm07-term-trigger` | 1 | 1 | = |
| `invitation-contract` | 16 | 16 | = |
| `invitation-landing` | 11 | 11 | = |
| `performance` | 1 | 1 | = |
| `perm-1e1cg1co` | 1 | 1 | = |
| `perm-2e-asymmetric` | 1 | 1 | = |
| `perm-2e-shared` | 2 | 2 | = |
| `perm-access-disable` | 2 | 2 | = |
| `perm-answers-locked` | 6 | 6 | = |
| `perm-candidate-editing` | 37 | 37 | = |
| `perm-closed-project` | 22 | 22 | = |
| `perm-contestant-nominations` | 160 | 160 | = |
| `perm-disable-allow-open` | 3 | 3 | = |
| `perm-disable-election-1co` | 1 | 1 | = |
| `perm-disable-election-2co` | 1 | 1 | = |
| `perm-disjoint-1co` | 2 | 2 | = |
| `perm-header-show-help` | 1 | 1 | = |
| `perm-hide-all-nominations` | 1 | 1 | = |
| `perm-hide-category-tags` | 1 | 1 | = |
| `perm-hide-election-tags` | 1 | 1 | = |
| `perm-hide-hero` | 1 | 1 | = |
| `perm-hide-if-missing-answers` | 1 | 1 | = |
| `perm-interactive-info` | 4 | 4 | = |
| `perm-locale-subset` | 6 | 6 | = |
| `perm-localisation-positive` | 2 | 2 | = |
| `perm-missing-nominations` | 1 | 1 | = |
| `perm-not-located-2e2cg` | 5 | 5 | = |
| `perm-org-matching` | 3 | 3 | = |
| `perm-organization-editing` | 47 | 47 | = |
| `perm-per-app-notifications` | 2 | 2 | = |
| `perm-question-drafts` | 7 | 7 | = |
| `perm-question-video` | 4 | 4 | = |
| `perm-show-feedback-survey` | 6 | 6 | = |
| `perm-startfromcg` | 6 | 6 | = |
| `perm-unnominated-entities` | 76 | 76 | = |
| `storage-cleanup` | 3 | 3 | = |
| `support-fallback` | 6 | 6 | = |
| `support-notify` | 5 | 5 | = |
| `support-tickets` | 9 | 9 | = |
| `voter-alliance` | 1 | 1 | = |
| `voter-dark-mode` | 1 | 1 | = |
| `voter-journey` | 3 | 3 | = |
| `voter-journey-mobile` | 1 | 1 | = |
| `voter-locale-prefix` | 3 | 3 | = |
| `voter-nominations` | 1 | 1 | = |
| `voter-pageview-only` | 1 | 1 | = |
| `voter-portrait-cache` | 1 | 1 | = |
| `voter-prefs-tracking` | 26 | 26 | = |
| `voter-results-redraw` | 5 | 5 | = |
| **total** | **1199** | **1199** | = |

- Opt-in listings (`npx playwright test --list --project <p>` with the flags of 274-02; each total includes the project's dependency projects):

| Project | Flags | `Total:` line | The project's own tests |
|---|---|---|---|
| `downstream-fixture` | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` | `11 tests in 3 files` | 9 (+ `data-setup-base`, `data-teardown-base`) |
| `central-bank-id` | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1` | `9 tests in 3 files` | 7 (+ base setup and teardown) |
| `central-recovery` | the same + `PLAYWRIGHT_EDGE_HOST_MODE=1` | `6 tests in 3 files` | 4 (+ base setup and teardown) |
| `two-project-isolation` | the same as `central-recovery` | `8 tests in 1 file` | 8 |
| `edge-host-mode` | `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1` | `6 tests in 1 file` | 6 |
| `analytics-consent-free` | `PLAYWRIGHT_ANALYTICS_STANDALONE=1` | `7 tests in 3 files` | 5 (+ `data-setup-analytics-standalone`, `data-teardown-analytics-standalone`) |

### Title reference (research F4, A2)

- `git archive 776c54572 | tar -x -C tmp/274-base` (the whole tree, 260 MB, inside the repository so the root `node_modules` resolve); `cd tmp/274-base/tests && npx playwright test --list --grep-invert @probe` → `base-776c54572-default.txt`: `Total: 1199 tests in 167 files`. `tmp/274-base` removed.
- Comparison: the test lines of both lists, `sed -E 's/:[0-9]+:[0-9]+ › / › /'`, sorted: **`cmp` equal** (1199 = 1199 lines; sorted set sha256 `a6afc29d…daab3`). The two files are in fact byte-equal, line and column numbers included (both sha256 `31695c3a…0c7e`). A2 holds; nothing to explain.

### Expected totals for the close

- **274-06** (full single-mode run on the upgraded database): `observed_expected=1199`, `observed_unexpected=0`, `observed_flaky=0`, `observed_skipped=0`; every project's `passed` and `total` equal to the table above (`E2E-EXPECTED.json`); the run's title set equal to `tmp/274-04-list/tip-default.txt`.
- **expected 1199 = 1199 (`270.1-full-4`) + 0 (271) + 0 (272) + 0 (273) + 0 (274, opt-in moves)**.
- **274-07** (opt-in runs after a reset): `two-project-isolation` 8, `central-recovery` 6, `central-bank-id` 9, `downstream-fixture` 11, `edge-host-mode` 6, `analytics-consent-free` 7, each `passed` equal to its listing total.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Three single-mode `frontend-service` Terraform runs were red**
- **Found during:** Task 2 (`test-modules`).
- **Issue:** `environment_split`, `identity_provider_idura` and `omit_removes_an_entry` derived their expected count from every non-provider entry of `task-environment.json`, including the three host-mode entries that the module gives the task only with `tenant_zone` (expected 21, actual 18). The base's json-derived counts (`1a853bcdb`) met 265-03's host-mode entries (`1187df05a`) at the 2026-12-20 rebuild. The module was right; the test was wrong.
- **Fix:** the three counts leave out `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER`; two error messages say "no tenant zone". `terraform fmt -check` clean. Then `test-modules` 59/23/34 green. It was fixed before the gates ran, so every gate ran on the fix.
- **Files modified:** `infra/modules/frontend-service/tests/frontend_service.tftest.hcl`. It is outside `apps/supabase`, `packages`, `instance` and `apps/frontend/src`, so the "numbers since the phase start" truth holds.
- **Commit:** `fdb7f2d47`.

**2. [Rule 3 - Blocking] Terraform providers from a verified mirror**
- **Found during:** Task 2. `registry.terraform.io` answers 403 through this session's proxy (270 fetched providers through it). The plan's fallback was to cite the defaults. Instead the providers came from a filesystem mirror already in the session scratchpad, used only after each zip's sha256 matched a `zh:` hash in the tracked `.terraform.lock.hcl` files. Nothing was installed into the repository or by a package manager. The defaults are cited as well.

**3. Overlay restore needed clean output directories**
- **Found during:** Task 2. Turbo's cache replay restores the cached outputs without removing the overlay build's extra files: 22 extra chunks in `packages/app-shared/dist`, 510 extra files in `apps/frontend/build`, and 5 un-rewritten files in `src/lib/paraglide`. `packages/app-shared/dist` was removed and replayed, which restored the digest. `apps/frontend/build` and `src/lib/paraglide` were removed and rebuilt with `--force`. No tracked file was involved. This is recorded as how the restore was done, not as a code change.

## Hand-backs

- **274-05:** cite § CLOSE-03 static evidence below for D-14's Terraform clause and D-15. The production build 274-05 makes should start from clean output directories (see deviation 3).
- **274-06:** the gates head is `bccd5690b`. If a fix touches code, re-run this plan's gates (D-18).
- None for `CLAUDE.md`, STATE, ROADMAP or REQUIREMENTS.

## Known Stubs

None.

## CLOSE-03 static evidence

### Terraform single-mode cases (D-14)

- **Binary.** No Terraform on `PATH`. `terraform_1.17.2_linux_amd64.zip` and `terraform_1.17.2_SHA256SUMS` from `https://releases.hashicorp.com/terraform/1.17.2/` into `tmp/274-terraform/`; `sha256sum -c` of the zip's line: `OK`, `e6f16b2f0b137ee5729caa8c4e79a3bae4ee261acd198a1fcfa8584a6296605b` (the same digest 270-10 recorded). `terraform version`: `Terraform v1.17.2 on linux_amd64`. `CHECKPOINT_DISABLE=1`, the binary first on `PATH` for the command only. `tmp/274-terraform/` removed after.
- **Providers.** `registry.terraform.io` is refused by this session's proxy (HTTP 403, `connect_rejected`), so the first `test-modules` stopped at `init` of `frontend-service` (exit 1, "could not connect to registry.terraform.io"). The session scratchpad holds a filesystem mirror of the three providers the modules need (`hashicorp/aws` 6.68.0, `hashicorp/random` 3.9.1, `supabase/supabase` 1.11.0, linux_amd64 zips). Each zip's `sha256` equals a `zh:` hash in tracked lock files (aws `b2511842…daecd` in `infra/bootstrap`, `infra/envs/example/aws` and `dns-mail` locks; random `60b4f8a8…de4097` in `infra/envs/example/aws` and `staging/aws`; supabase `5a0dbc0f…9b192` in `infra/envs/{example,scratch,staging}/supabase`), so the mirror is the registry's published package. It was used through `TF_CLI_CONFIG_FILE` (a `provider_installation { filesystem_mirror }` file in the scratchpad); nothing installed into the repository.
- **First run: red.** `infra/scripts/terraform-checks.sh test-modules` exit 1: `frontend-service` 56 passed, 3 failed: `environment_split` (`:208`, actual 18, expected 21), `identity_provider_idura` (`:244`, 27 vs 30), `omit_removes_an_entry` (`:322`). All three are **single-mode** runs (no `tenant_zone`). Root cause: the assertions derive the expected count from every non-provider entry of `task-environment.json`, which includes `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER`; the module gives those three to the task only with `tenant_zone` set (`main.tf:26-39`), so 18 is right and the test was wrong. The json-derived count came from the base's `1a853bcdb` (question import, `BODY_SIZE_LIMIT`), the three host-mode entries from 265-03's `1187df05a`; they met at the 2026-12-20 rebuild, after 270-10's green 59/59. Fixed in `fdb7f2d47` (the three counts leave out the three host-mode names; test file only).
- **Second run: green.** `test-modules` exit 0: `frontend-service` 59 passed, 0 failed; `pipeline-roles` 23/23; `supabase` 34/34 (`function_secrets` 8, `legacy_keys` 2, `settings` 24).
- **The single-mode cases, by name.** `frontend-service`: `environment_split`, `identity_provider_idura`, `omit_removes_an_entry`, `host_mode_off_without_a_tenant_zone` (pass; no host-mode entry, `ORIGIN` and `PUBLIC_PROJECT_ID` kept), and every other run without `tenant_zone`. `supabase` `function_secrets.tftest.hcl`: `neither` (no `tenant_zone`, no `mail_reply_to`), `mail_reply_to`, `central_host_label_without_tenant_zone`; `settings.tftest.hcl`: `defaults` (no `tenant_zone`). Every one passes.
- **Defaults of the milestone's new inputs** (`git grep` of `infra/modules/*/variables.tf`): `tenant_zone` `default = null` in `frontend-service/variables.tf:19`, `pipeline-roles/variables.tf:169`, `supabase/variables.tf:35`; `mail_reply_to` `default = null` in `supabase/variables.tf:97`; `central_host_label` `default = "admin"` in `frontend-service/variables.tf:36` and `supabase/variables.tf:46`, read only when `tenant_zone` is set. A deployment that sets none of them gets the single-mode plan the runs above assert.

### The downstream overlay build (D-15, A7)

- **Overlay.** `/home/user/deploy-nuortenvaalikone` at `42e0716` (read only): `instance/staticSettings.json` (`admin.email`, `supportedLocales` fi default, sv, en) and `instance/messages/{en,fi,sv}.json`.
- **Digest before.** `find packages/app-shared/dist -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum`: `782dd2ef346a7642a94fa44cc7177db1d3b7234bbe575047038165e2ac237439` (375 files).
- **Build with the overlay.** `staticSettings.json` and `messages/` copied into `instance/` (untracked only); `yarn build --filter=@openvaa/frontend...`: exit 0, `Tasks: 12 successful, 12 total` (`@openvaa/app-shared` and `@openvaa/frontend` cache misses, so both built with the overlay; the `app-shared` output then held "Suomi", digest `864b6075…27c7`). No tracked file changed (`git status --porcelain` showed only the two untracked copies). No key was refused.
- **Restore.** Copies removed; `git status --porcelain instance` empty; `yarn build` exit 0 (`14 successful`, cache replay). The replay writes the cached outputs without clearing the output directories, so 22 chunk files of the overlay build stayed in `packages/app-shared/dist` (397 files) and 510 files in `apps/frontend/build`. `packages/app-shared/dist` removed and `yarn build` replayed: digest `782dd2ef…7439`, 375 files, **equal to before**. `apps/frontend/build` and `apps/frontend/src/lib/paraglide` removed and `yarn build --filter=@openvaa/frontend --force` (0 cached, 11 successful) rebuilt them from the tree; the `app-shared` digest after that forced build is again `782dd2ef…7439`.
- **Result.** The tip builds unchanged with the real downstream's overlay, and the tree and the `app-shared` output are as before it.

## Self-Check: PASSED

- `.claude/skills/database/SKILL.md` carries `2026-12-21` at `:20` and the new counts; `infra/modules/frontend-service/tests/frontend_service.tftest.hcl` carries the fix; this file exists.
- Commits `f6130a93a`, `fdb7f2d47`, `bccd5690b` are in `git log`.
- `tmp/274-04-list/tip-default.txt` and `base-776c54572-default.txt` exist; `tmp/274-terraform` and `tmp/274-base` are removed; `git status --porcelain instance` is empty.
