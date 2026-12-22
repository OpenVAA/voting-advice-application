---
phase: 229-milestone-close
plan: 01
subsystem: merge of the review base (akita-ship-wip, v2.21)
tags: [merge, migrations, admin-kit, branding, e2e, CLOSE-01]
requires: []
provides:
  - "origin/akita-ship-wip (1fe3f8ec2) is an ancestor of the branch, through merge commit 005ac56b7"
  - "this branch's migrations renumbered 00038-00040"
  - "the base's per-project E2E count delta: +135, and +2 from this plan"
affects: [229-02, 229 full run]
key-files:
  modified:
    - apps/frontend/src/lib/server/http/bodySizeHandle.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
    - apps/frontend/src/lib/admin/features.ts
    - tests/tests/specs/admin/admin-a11y-scan.spec.ts
    - tests/tests/fixtures/contestant/contestantEntityPages.fixture.ts
    - tests/tests/helpers/timeouts.ts
decisions:
  - "The Branding page is a kit page: AdminPage, StatusBanner, FormField, ConfirmDialog, one entry of ADMIN_FEATURE_PAGES, and a tenth page of admin-a11y-scan"
  - "BODY_SIZE_LIMIT is 16M in the frontend image, and the branding page's four file actions are exempt from the 512K hook"
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 01: Merge of the Review Base Summary

The branch now contains `origin/akita-ship-wip` at 1fe3f8ec2 through one merge commit; no commit of either side was rewritten and nothing was pushed. The merge had one break that Git did not show and that users would have met: the base's body-size hook refused every branding upload over 512K. It is fixed.

PRE a64708f34, merge base 77965c408, base tip 1fe3f8ec2. Files changed since the merge base: 1137 ours, 1047 theirs, 72 on both sides, 26 conflicted.

## Commits

| Commit | What |
| --- | --- |
| 005ac56b7 | The merge, with every conflict and the compile, guard and unit-test breaks |
| 992dd1d91 | fix: branding uploads past the body-size hook; image limit 11M to 16M |
| 3e6e9404c | fix: the branding page on the Admin kit; tenth page of `admin-a11y-scan`; the light admin-context module |
| 6f1a2f535 | docs: table formatting |
| 85166defc | fix: a race in three `contestant-entity-selection` tests |
| b2421845f | docs: merged pgTAP totals in the database skill |
| 2df32fa50 | test: contestant page loads get the budget of the data they wait for |
| 809548861 | test: the contestant journey's ceiling is 360 s, from 240 s |

## Migrations

The base's 00001-00037 are byte-identical to its own. Ours follow, bytes unchanged:

| Was | Is |
| --- | --- |
| 00033_public_branding.sql | 00038_public_branding.sql |
| 00034_account_mail_branding.sql | 00039_account_mail_branding.sql |
| 00035_public_posters.sql | 00040_public_posters.sql |

Ours replace two functions, `public.get_public_app_settings(uuid)` (00038, 00040) and `public.account_access_mail_settings(uuid)` (00039). Neither name occurs in 00033-00037, so no object is defined by both sides. `check:schema-equivalence` passes. A database that already ran ours under the old numbers must be reset.

## Conflicts and both-sides review

**C** marks the 26 conflicts. Every line either side added or removed was compared with the result by script, then the two diffs of each file were read. Generated files (`translationKey.ts`, the two generated docs pages, `yarn.lock`) were judged by regenerating them, and the skill and `tests/README.md` diffs were read in part (long lines cut), so those rest mainly on the line comparison.

| File | Ours | Base | Result |
| --- | --- | --- | --- |
| `.claude/skills/components/context-reactivity.md` | research, preview and nomination-count accessors | `taskState.` prefixes | both kept; no change needed |
| `.claude/skills/database/SKILL.md` | branding members of `get_public_app_settings` | drafts, integrity, order keys, import | both kept; "migration 00035" for the share image was wrong after the renumbering: now 00040 (3e6e9404c) |
| `.claude/skills/database/rls-policy-map.md` | branding answer and writes | draft policies, import functions | both kept; no change needed |
| `.claude/skills/database/schema-reference.md` | branding members, mail settings | draft and order-key columns, new functions | both kept; no change needed |
| `.env.example` | `PUBLIC_ASSETS_URL` | `BODY_SIZE_LIMIT` | both kept; the limit text now names the branding uploads (992dd1d91) |
| **C** `.planning/PROJECT.md` | v2.20 entries | v2.21 entries | union |
| `apps/docs/src/lib/navigation.config.ts` | Video content page | Question interchange page | both kept; no change needed |
| **C** `apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md` | branding editor in the list of tools | question tools, kit | one sentence naming all; body-size text widened (992dd1d91) |
| `apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md` | ranking `rangeLabels` | scope keys, `draft`, question import | both kept; no change needed |
| `apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md` | weights, preview, research hooks | export and import events | both kept; no change needed |
| `apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md` | fourteen function variables | Request size section | both kept; row widened to the branding uploads and the image default (992dd1d91, 6f1a2f535) |
| `apps/docs/src/routes/(content)/developers-guide/contributing/workflows/+page.md` | reformatted table | reformatted table | both kept; no change needed |
| `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md` | branding uploads and mailed logo | compose host name | both kept; 11M is now 16M (992dd1d91) |
| **C** `apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md` | component list | component list | regenerated; the generator leaves no diff |
| `apps/docs/src/routes/(content)/developers-guide/frontend/routing/generated/+page.md` | `branding/` | `questions/` routes | regenerated; the generator leaves no diff |
| `apps/docs/src/routes/(content)/publishers-guide/preparing/the-statements-or-questions-posed/+page.md` | ranking end labels | entering and importing statements | both kept; no change needed |
| `apps/frontend/package.json` | `marked`, `jsdom` as a dependency | spreadsheet readers | both kept; no change needed |
| `apps/frontend/project.inlang/settings.json` | `adminApp.branding` | three catalogues, factor analysis out | both kept; no change needed |
| `apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte` | weights only | kit colours and labels | both kept; no change needed |
| **C** `apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte` | weights only | new markup | base's markup in our weight scale (no `font-medium`) |
| **C** `apps/frontend/src/lib/admin/contestants/components/CopyableValue.svelte` | weights only | `FormField` | base's, without `font-mono` |
| `apps/frontend/src/lib/analytics/events.fixtures.ts` | weights, preview events | question import and export events | both kept; no change needed |
| `apps/frontend/src/lib/analytics/events.schema.test.ts` | same | same | both kept; no change needed |
| **C** `apps/frontend/src/lib/analytics/events.schema.ts` | same | same | union; one doc comment names both |
| **C** `apps/frontend/src/lib/analytics/pageviewRoutes.ts` | `AdminAppBranding` | question routes | union |
| **C** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts` | branding cases | question cases | union; one write-chain helper serves both sides' mocks |
| **C** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` | branding load and save | question reads and writes | union; branding uses the base's `VersionedWriteOutcome` and `rpcRefusalOf` |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts` | edge-runtime retry cases | `questionsChanged` case | both kept; no change needed |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` | edge-runtime retry | draft refusal, renamed refusal codes | both kept; no change needed |
| **C** `apps/frontend/src/lib/api/adminWriter.ts` | type exports | type exports | union |
| `apps/frontend/src/lib/api/base/dataWriter.type.ts` | `StoredVideoField` | `questionsChanged`, moved job types | both kept; no change needed |
| `apps/frontend/src/lib/components/icon/icons.ts` | fullscreen, share | upload | both kept; no change needed |
| `apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts` | research members | context key moved to `getAdminContext.ts` | both kept; our `AdminTopBarActions` still imported the class through the barrel, so the voter layout did too: now the light module (3e6e9404c) |
| `apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts` | research members | drafts kept out of the question lists | both kept; no change needed |
| `apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte` | question weights | order from the data model, not `sortQuestions` | both kept; no change needed |
| **C** `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte` | Branding item | renders `ADMIN_FEATURE_PAGES` | base's; Branding is an entry of `features.ts` |
| `apps/frontend/src/lib/i18n/tests/translations.test.ts` | allowlist entries | allowlist entries | both kept; six entries added for the contrast sample "Aa" |
| **C** `apps/frontend/src/lib/layouts/main/Banner.svelte` | static bar with per-app actions | admin-context import path | ours; the import is not in the file any more |
| **C** `apps/frontend/src/lib/layouts/main/Banner.svelte.test.ts` | static bar with per-app actions | admin-context import path | ours; the import is not in the file any more |
| `apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts` | video settings cases | admin-context mock path | both kept; the admin-context mock is unused with our static bar (left) |
| **C** `apps/frontend/src/lib/routes/route.ts` | `AdminAppBranding` | question routes | union |
| `apps/frontend/src/lib/types/generated/translationKey.ts` | generated | generated | regenerated |
| **C** `apps/frontend/src/routes/admin/(protected)/+page.svelte` | Branding button | renders `ADMIN_FEATURE_PAGES` | base's |
| **C** `apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte` | weights only | kit version | base's |
| **C** `apps/frontend/src/routes/admin/+layout.svelte` | `actions` snippet | `admin-shell` wrapper | both |
| `apps/frontend/src/routes/admin/layout.svelte.test.ts` | actions mock | wrapper case | both kept; no change needed |
| `apps/frontend/src/routes/admin/login/+page.svelte` | poster hero | `StatusBanner` | both kept; no change needed |
| **C** `apps/frontend/src/routes/admin/login/page.svelte.test.ts` | hero cases | banner cases | base's file with our cases |
| **C** `apps/supabase/supabase/migrations.manifest.json` | three entries | five entries | 33-37 then ours as 38-40 |
| `apps/supabase/supabase/schema/301-auth-functions.sql` | comment | draft functions | both kept; no change needed |
| **C** `package.json` | WebKit and VoiceOver guards | kit and literals guards | both, also in `lint:check` |
| `packages/app-shared/README.md` | `fonts` subpath | interchange format, build | both kept; no change needed |
| `packages/app-shared/package.json` | `./fonts` export | `sideEffects: false` | both; the export follows the new output path |
| `packages/app-shared/src/data/schemas/index.ts` | five schemas | question admin schema | both kept; no change needed |
| **C** `packages/app-shared/src/index.ts` | exports | exports | union |
| **C** `packages/app-shared/tsup.config.ts` | `fonts` entry, no splitting | every module an entry, splitting | base's (our `splitting: false` had survived below it and was removed: two package-build tests caught it) |
| `packages/dev-seed/README.md` | `perm-branding`, `customization` | interchange file loading | both kept; no change needed |
| `packages/dev-seed/src/supabaseAdminClient.ts` | branding storage | `linkQuestionScopes` removed | both kept; our two writer tests still mocked the removed method: dropped |
| `packages/dev-seed/src/templates/e2e/base.ts` | `customization: {}`, no `headerStyle` | comments | both kept; no change needed |
| `packages/dev-seed/src/templates/index.ts` | four templates | `perm-question-drafts` | both kept; no change needed |
| **C** `packages/dev-seed/src/writer.ts` | customization and video passes | two-pass import | both; the interchange fixture held a category video our check refuses, so the fixture now has the stored shape |
| `packages/dev-seed/tests/writerSettingsValidation.test.ts` | branding mocks | mock removed | both kept; no change needed |
| `scripts/assert-project-scoped-queries.mjs` | four guarded sources | four RPCs | both kept; no change needed |
| **C** `tests/README.md` | branding and opt-in projects | question and scan projects | both kept; diagrams joined, ten pages |
| `tests/playwright.config.ts` | four chain setups, WebKit, VoiceOver | anchor and `perm-question-drafts` | both kept; the drafts pair is first, ours follow `perm-1e1cg1co` |
| `tests/tests/fixtures/admin/adminLoginPage.fixture.ts` | lazy client | banner is an alert | both kept; no change needed |
| `tests/tests/fixtures/admin/adminNominationReview.fixture.ts` | lazy client `svc()` | result helpers | both kept; no change needed |
| **C** `tests/tests/specs/admin/admin-access.spec.ts` | comment | comment, cases | base's comment |
| `tests/tests/specs/admin/admin-nomination-review.spec.ts` | `svc()` | dismiss case | both kept; no change needed |
| **C** `tests/tests/utils/invitationConstants.ts` | address prefixes | address prefixes | union |
| `tests/tests/utils/supabaseAdminClient.ts` | project editor helper | `idByExternalId` | both kept; no change needed |
| `yarn.lock` | lock | lock | `yarn install` leaves no diff |

## Breaks outside the conflicts

| Found | Fix |
| --- | --- |
| The base's `bodySizeHandle` holds every POST but its listed actions to 512K. Branding font, image, partner logo and page hero uploads over that would answer 413 | The four actions are listed; four new unit cases were red before the fix (992dd1d91) |
| `ButtonWithConfirmation` lost its dialog mode, so the branding group Reset would have changed to an inline confirmation | `ConfirmDialog`, destructive, with a new unit test (merge) |
| `confirmationType` passed by three branding components; `Button`'s new union broke `VideoLoopToggle`'s type | Removed; omitted from the type (merge) |
| `assert:admin-kit-markup`: three raw inputs in `FontForm`. `assert:admin-literals`: the "Aa" contrast sample | `FormField`, which gained the type `url`; the sample is a message in seven locales with an allowlist entry in six (merge) |
| The branding page used `MainContent` and its own alert boxes | `AdminPage`, `StatusBanner`, kit spacing (3e6e9404c). The unit test's `text-error` class check became a check of the kit's error border |
| The interchange fixture's category video had no valid stored shape | Fixture corrected (merge) |

## Gates

| Gate | Result |
| --- | --- |
| `yarn build`, `lint:check`, `format:check`, `typecheck:tests` | pass |
| Frontend `check` | 0 errors, 0 warnings |
| All root `assert:*` | pass |
| `test:unit` | pass; frontend 16930 passed, 33 skipped; repo gates 393 passed, 1 skipped |
| pgTAP | 93 files, 4200 tests, pass |
| `db:lint:sql`, `check:schema-equivalence` | pass |
| `db:types` | no diff on a freshly reset database. Straight after pgTAP it lists the test helpers pgTAP leaves behind |

Gates ran on 3e6e9404c, `format:check` again on the tree of 6f1a2f535. The later commits touch only tests and one skill: eslint on the changed files, prettier, `typecheck:tests`, `assert:comment-hygiene` and the tests' own unit tests (620) were rerun for them.

Not run, because they need a target or a hosted environment: `check:env-pairs-agree`, `check:migration-drift`, `check:seed`, `check:deployment-settings`, `check:proxy-topology`, `check:env-local`. Terraform validation was not run either; `infra/` changed in one description string and one comment.

## E2E runs

All with `--no-db-reset --no-watch`, one project each. No run was void.

| Run dir (tests/e2e-runs/) | Commit | Passed | Judge |
| --- | --- | --- | --- |
| 229-01-perm-show-feedback-survey | 6f1a2f535 | 650/650 | green: 228-close 515 + 135 |
| 229-01-a11y-smoke | 6f1a2f535 | 28 | equals 228-close |
| 229-01-cold-entry-dataroot | 6f1a2f535 | 7 | equals 228-close |
| 229-01-voter-results-redraw | 6f1a2f535 | 7 | equals 228-close |
| 229-01-voter-nominations | 6f1a2f535 | 3 | equals 228-close |
| 229-01-voter-journey-mobile | 6f1a2f535 | 3 | equals 228-close |
| 229-01-analytics-default-standalone | 6f1a2f535 | 28 | equals 228-close |
| 229-01-analytics-consent-free | 6f1a2f535 | 7 | equals 228-close |
| 229-01-admin-access | 6f1a2f535 | 547, 1 failed, 553 did not run | **red**, diagnosed below |
| 229-01-debug-refresh-red, -held | 85166defc's parent + 1.5 s delay | 8, 2 failed | the failure reproduced, twice |
| 229-01-debug-refresh-held-2 | the fix + the same delay | 10/10 | green |
| 229-01-admin-access-2 | b2421845f | 1 failed | **red**, diagnosed below; stopped by me after the failure |
| 229-01-admin-access-3 | 2df32fa50 | 1 failed | **red**, diagnosed below |
| **229-01-admin-access-4** | 809548861 | **1101/1101** (1.5 h) | green |

What covers which area: `admin-questions`, `admin-contestants`, `admin-nomination-review`, `admin-access`, `admin-account-flows` the Admin kit, navigation, login and admin writer; `admin-a11y-scan` the ten Admin pages; `perm-branding`, `-editor`, `-mail` and `candidate-mail` the branding page, migrations 38-40 and the mails; `perm-front-page` the header and posters; `perm-question-drafts` the drafts; the analytics runs the event union; `a11y-smoke`, `voter-*` and `cold-entry-dataroot` the voter bundle and `EntityDetails`. No E2E posts a branding file over 512K: that fix rests on unit tests.

Projects with a count in the 227 or 228 close run were judged against it, the changed ones against the delta below. `voter-prefs-tracking`, `perm-candidate-editing` and six setup and teardown projects are in neither close run and were judged against `--list`.

Not run in this plan, 129 tests, left to the phase's full run: `bank-auth`, `contestant-identity-provider`, `contestant-identity-provider-matrix`, `cold-entry-dataroot-contestant`, `perm-closed-project`, `voter-dark-mode`, `voter-alliance`, `invitation-contract`, `invitation-landing`, `auth-service-contract`, `storage-cleanup`, `performance`, `_probes`, and the setup and teardown of these.

### The red runs

`admin-access` was red three times, each time on a different cause. All are in contestant tests; neither side of the merge changed the behaviour behind them.

1. **`229-01-admin-access`: `contestant-entity-selection`**, "the header's Log out when the sign-out answers with a failure and the cookies are gone: a link finds the session gone...", got the login screen instead of the home. It had passed in the first chain run on the same commit. Moving from the home to the profile refreshes the entity's data in the background; that refresh was still under way when the test ended the session on the server, and its answer led the page to the login screen, as it should. Holding the refresh for 1.5 s failed this test and its sibling at the same step. The three tests that end the session this way now wait for it (`clickHomeProfileEntryAndSettle`).
2. **`229-01-admin-access-2`: `contestant-journey` step 18.7**, the saved ranking not shown within 10 s of a reload. The page asked for its data 8.2 s after its document was requested, then still had to receive it. The wait held two answers and had one answer's budget. The page loads of this journey and of the questions-overview fixture now have two (`CONTESTANT_PAGE_SHOWN_TIMEOUT`), as the entity home has had since phase 227.
3. **`229-01-admin-access-3`: `contestant-journey`**, every step completed, but in 250 s against a 240 s ceiling. It took 178 s in the 227 close, 206 s in 228's, then 222 and 227 s here. The ceiling is now 360 s; the green run took 236 s.

Fixes 2 and 3 are longer waits. No assertion changed, but they accommodate slow page loads and do not explain them.

**For D-08 (the slow second tab):** the same slowness appears in a single tab. In run 2's journey trace each document load fetches 420-450 separate modules from the dev server before its first data request, and the time to that request rose from 3.8 s early in the test to 8.2 s late, at an unchanged module count. In run 3 it ranged from 3.1 to 8.6 s. So the time follows the load on the host or the dev server, not the page. Which of the two was not established. The merge did not add to it: the 514 tests of the 228 close took the same total time after the merge (ratio 1.00).

## The base's E2E count delta

`playwright test --list`, default projects: 1131 tests at PRE, 1268 now.

| Project | PRE | Now | Delta |
| --- | --- | --- | --- |
| admin-questions | 0 | 101 | +101 |
| admin-a11y-scan | 0 | 22 | +22: 20 from the base, 2 from this plan (Branding, light and dark) |
| perm-question-drafts | 0 | 7 | +7 |
| admin-access | 17 | 19 | +2 |
| admin-contestants | 46 | 48 | +2 |
| admin-nomination-review | 47 | 48 | +1 |
| data-setup-perm-question-drafts | 0 | 1 | +1 |
| data-teardown-perm-question-drafts | 0 | 1 | +1 |
| **Total** | 1131 | 1268 | **+137: base +135, this plan +2** |

Every other project is unchanged, the stand-alone analytics projects too (26 and 5, judged against 228-close).

## Deviations from plan

- The base's delta includes nothing for `perm-1e1cg1co`, but it is no longer the first perm setup: `perm-question-drafts` is.
- Three commits of E2E test fixes (85166defc, 2df32fa50, 809548861) that the plan did not foresee.
- `--project admin-access` pulls 1101 of the 1268 tests. It is one targeted project, but close to a full run in time.

## Open

- **D-08** is untouched by this plan beyond the evidence above. If it finds a cause in the app, both contestant page budgets and the journey's ceiling should be reviewed with it.
- **Human check:** the base carried an item to look at the kit under the v2.20 branding once both are merged (its UAT 6). Automated scans pass; nobody has looked.
- The question import neither validates `custom_data.video` nor treats the languages in `rangeLabels` as locale keys. An invalid video is ignored by the voter app, and range labels are carried whole, so a locale the project does not serve is not reported. Not a merge break; not changed.
- `Layout.svelte.test.ts` keeps an admin-context mock the static header no longer needs.

## Self-Check: PASSED

The merge has both parents, 1fe3f8ec2 is an ancestor of HEAD, migrations 00001-00037 equal the base's, our three equal their old bytes, and every commit above exists.
