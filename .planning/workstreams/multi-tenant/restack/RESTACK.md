# Restack of `feat/multi-tenant-foundations` on v2.21 (2026-12-15)

## Refs

| What | Ref |
|------|-----|
| Old base | `ee1234fa1` (admin-content Phase 243 close) |
| Old head | `4a95dcd7c` (backup tag `backup/multi-tenant-pre-restack`) |
| New base | `f297d2c68` = `origin/feat/admin-content-editing` (v2.21 restacked on `akita-ship-wip` `42560169a`, then Phases 245–246; carries XC-4, SRV-1, XC-56) |
| Command | `git rebase --onto f297d2c68 ee1234fa1 feat/multi-tenant-foundations` (rerere on, `zdiff3`) |
| Rebased head before renumbering | `560fa5553` (local tag `restack-mt-raw`) |
| Head before the akita picks | `83c2c6c6b` (local tag `restack-mt-prepick`) |
| New head | the commit recording this file (on top of `cceab5870`, the tree both E2E runs ran on) |

The old range held 172 non-merge commits and three merges (`363314e97`, `811ce845e`, `e45ade4dc`, the phase-branch merges of 262, 263 and 264). The rebase kept all 172, linearised, none empty and none dropped; the merges are gone, as a rebase flattens them. `git range-diff` pairs 169 of them directly; the other three (`a85f865b6`, `4e239eb8a`, `9e2726f62`) changed enough in resolution that it lists them unpaired, and they are present as `b649f01d7`, `6b4d05b2a` and `f99997f44`.

On top: the renumbering commit, seven fix commits (six `fix(rebase)` and one skill-doc commit) and 28 commits picked from `akita-ship-wip`. In all, 207 commits on `f297d2c68`.

## Conflicts and resolutions, by file

Every resolution keeps both sides' intent. `.planning/` shared files keep the base's content and add ours. `schema/*.sql` is the merged truth; our migrations are re-derived to be schema-equivalent to it, and no base migration was edited.

| File(s) | Resolution |
|---------|------------|
| `.planning/todos/pending/*` | union: base's `audit_acknowledged` + our `resolves_phase` |
| `apps/frontend/src/lib/server/analytics/runtime.ts`, `server/clientErrors/toExceptionEvent.ts` and tests | base's typed `ExceptionEvent` (parsed by `ExceptionEventAttributesSchema`) + our `EventStamp` parameter and `project` / `host` members; `VALID_EXCEPTION_EVENT` gains `project` and `host`; both client-error runtime tests kept |
| `apps/supabase/supabase/migrations.manifest.json` | regenerated each time: the base's entries, then ours, shas from disk |
| `apps/supabase/supabase/tests/database/07-rpc-security.test.sql` | each census list set-merged: anon nine (base's seven + `project_for_host`, `project_admin_contact`), authenticated the same nine + nineteen |
| `.claude/skills/database/SKILL.md` | ours during the rebase; the census paragraph and the `admin_pending_tasks` notes restated against the final 07 census and the base's `provisional` / `may_resolve_nominations` / `may_resolve_names` (commit `cceab5870`, `fbded15ce`) |
| `.claude/skills/database/schema-reference.md` | base's rows + our rows (incl. `admin_pending_tasks_across`); the header's counts measured on the applied database: public 24, private 5, 29 `CREATE TABLE`, 40 schema files |
| `infra/scripts/bootstrap*.sql`, `infra/scripts/check-bootstrap.sh` | ours (the two-step split); the base's two edits ported into the steps (the `service_role_key` cleanup block removed, the `BOOTSTRAP_DEFAULT_LOCALE` note added); `check-bootstrap.sh` on the base's `isolated-client.sh` (`start_owned_instance`, `$ISO_DB_CONTAINER`, `$ISO_HARNESS`) with our step checks and grant script |
| `.github/workflows/main.yaml` | bootstrap-check step: our name and comment, every other base change kept |
| deployment docs `+page.md`, `infra/README.md` | base's default-locale sentence and table rows + our registration-mode wording and three bootstrap rows |
| `schema/110-admin-audit-log.sql`, `schema/302-rls*.sql`, migration `00040` (was `00031`) | our restructured header + the base's third helper `private.audit_acting_write`; the action check gains the base's `name.approve` (24 entity actions); our four-arm read policy comment |
| `packages/app-shared/src/data/schemas/nominationReview.schema.ts`, `index.ts`, `projectAdministration.schema.ts` | base's rename `QueueRowSchema` → `PendingTaskSchema`, exported (ours exported it); both new exports in `index.ts` |
| `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` and test | imports unioned (`QueueKind` → `PendingTaskKind`); the base moved `ADMIN_RPC_CODES` to `utils/refusalCodes.ts` `REFUSAL_CODES` + `isRefusal()`, so our codes (OV101 `invalidLabel`, OV102 `reservedLabel`, OV103 `noTenantZone`, OV106 `ownAuthority`, 23514 `checkViolation`) are folded there and our switches use them; `rpcRefusalOf(error)`; both helper blocks and both describe blocks kept |
| `scripts/assert-project-scoped-queries.mjs` | both doc paragraphs and dispositions; the base's removal of `get_caller_account_state` + our `project_admin_contact`; `holdAnalyticsSwitch.ts` in the utils list |
| `packages/app-shared/src/settings/storedSettings.schema.ts`, settings `README.md` | imports unioned (`LocalizedStringSchema` in its own module); our per-project section after the base's overlay paragraph |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` and test | the base's `projectClosed: true` answer, wrapped in our `withContact`; `holdAnalyticsSwitch` beside the base's `localizeCustomDataLists` (`fetchAllRows` now from app-shared); `answerImageResolver` + `reportPublicAnalyticsRefusal` both kept; tests: base's shape + our `analytics.enabled` |
| `apps/frontend/src/lib/analytics/trackingService.svelte.ts` and test | base's client-error forward policy + our `effectiveProjection(...)` member; both describe blocks |
| argument-condensation / question-info `+page.server.ts` | gate comments word-merged; our `load` and `requireFeatureAction` after the admin gate |
| `requireAdminIdentity.test.ts` | base's job-store harness (`jobStart.insert`, no fetch spy); our LLM-gate cases ported to it through `postWatchingForm()` |
| `scripts/assert-env-pair-registry.mjs` and test | base's iterative walk with `excludedDirs` + our ENOENT-below-root tolerance and injectable `readdir` (fourth parameter) |
| `apps/frontend/src/lib/server/analytics/relay.ts` | provider `none` → `sec-gpc` → `isSameOriginRequest` (403) → our `settingsFor` gate → the base's `readSameOriginJson`, so a project with analytics off still reads nothing past the headers |
| analytics developer docs | base's acting-as paragraph + our per-project section |

### Found by the gates after the rebase (fix commits)

| Commit | What |
|--------|------|
| `fbded15ce` | `admin_pending_tasks_across` (511 and `00040`) re-derived from the base's `admin_pending_tasks`: kind `provisional`, `nomination_is_provisional`, `entity_confirmed` on the provisional row, `entity_id` member, per-project `may_resolve_nominations` + `may_resolve_names`; pgTAP 91, `PendingTasksProjectSchema` and the writer test follow. pgTAP 91's equality assertion was the red that showed it, as 266-03 predicted |
| `27593e529` | the manifest sha of `00040` after that edit |
| `a5c60f844` | `supabase-types` regenerated: the rebase had left the `admin_revoke_grant` line inside `admin_request_notice_claim` |
| `53b5654e2` | `enqueueWhenAnalyticsOn` takes the base's `ExceptionEvent`; three `toExceptionEvent` test calls pass the stamp; a duplicated `delete` member in the admin writer test's mock chain; prettier on two files |
| `83c2c6c6b` | the relay reads `request.headers` once (the switch-off path read it twice once the base's origin check came first); the closed-project access expectation drops `voterApp` (the base answers `projectClosed` instead) |
| `cceab5870` | SKILL.md census paragraph and schema-reference counts restated for the merged schema |

## Renumbering (commit `5e62fb774`)

The base holds migrations up to `00037` and pgTAP up to `83`.

| Old | New |
|-----|-----|
| `00029_tenancy_data_model.sql` | `00038_tenancy_data_model.sql` |
| `00030_feedback_refused_when_archived.sql` | `00039_feedback_refused_when_archived.sql` |
| `00031_authority_queue_and_audit.sql` | `00040_authority_queue_and_audit.sql` |
| `00032_per_project_settings.sql` | `00041_per_project_settings.sql` |
| pgTAP `80-project-domains` … `90-per-project-settings` | `84-project-domains` … `94-per-project-settings` (80→84, 81→85, 82→86, 83→87, 84→88, 85→89, 86→90, 87→91, 88→92, 89→93, 90→94) |

Every full-name reference was rewritten (migration comments, pgTAP headers, the database skill, the writer integration test's "pgTAP file 85/90"), and the manifest regenerated. No pick added a migration.

## Picks from `akita-ship-wip` (`git cherry-pick -x`)

`origin/akita-ship-wip` at `d44345391`: 290 non-merge commits beyond `f297d2c68`'s merge base, none already present by patch (`git cherry`). 135 are not `docs`/`chore`. Picked: the correctness fixes (and their test commits) in code this branch or Phases 265/268 build on. `.planning/` changes of the picked commits were left out (they belong to akita's own workstream).

| Source | New | Why |
|--------|-----|-----|
| `1ca160e08` | `9db9ab045` | dev-seed refuses a whitespace-only `external_id` and an unset `SUPABASE_URL` (conflict: test imports; theirs' `createClient`/`afterEach`, our late `SupabaseAdminClient` import) |
| `cdc58db97` | `bcc1ef247` | dev-seed multi-choice emitters honour selection bounds |
| `18c835a2a`, `cbc989de9` | `24c49a32d`, `8389b5e77` | `account-access` names an unset variable and checks SMTP before any effect (the follow-up moves the check into the mailer) |
| `a5fea832a` | `19153817b` | pgTAP 67 link-row count scoped to its own project (conflict: theirs, project_a only, as it now seeds a project_b link row) |
| `4ad1d43e7` | — (empty) | pgTAP 66 audit-field check: already scoped here (ours also adds `entity_id IS NOT NULL`); skipped as empty |
| `de077359d` | `67bb450e3` | constituency selectors order by `sort_order`, then name |
| `d3a974665`, `15c963ca7` | `c0d7fb76a`, `1652a557c` | Drawer opens on mount only when `isOpen`; a broken translation override logged at warn, once |
| `2daf22ee3`, `5bef3f452`, `bd6dff383` | `5eb6df728`, `ba564f570`, `a9a8d0278` | a cookie write after the response no longer ends the server (+ E2E case in `cold-entry-dataroot`) |
| `978b66ef3`, `a77829a2b` | `3a6ab6e40`, `a5f024442` | intro step list renders once the data root holds the elections (+ E2E case) |
| `028549bd6`, `20d3e30ed`, `c1dfe68c1`, `daa0d80b3` | `f6a46a64c`, `4f8db4ec9`, `ead362b73`, `980c2e472` | confirm page Continue waits for hydration, works without JavaScript and when scripts never start (+ three E2E cases in `invitation-landing`) |
| `6ff6e0a76` | `e1b5f9612` | E2E harness `supabaseUrl()` has no localhost fallback |
| `325958b31`, `fd41bfadb` | `98eee283a`, `0b0809be1` | data writer reads an entity row's nullable columns at their declared type |
| `7b90f6d24`, `8b9d06c5f` | `99567d900`, `4ddad926b` | a build or paraglide compile that produced no message fails |
| `5ccac1937`, `2c64ca5c5` | `774812c53`, `8124b01eb` | default template's constituency ids out of the generator namespace |
| `88af2768a`, `4cfccfb80`, `5a7c1d868` | `cebdb6657`, `744d1e5d4`, `bffdcbf7b` | `supabaseHandle` awaits the session before `resolve` (+ E2E assertion on the refreshed cookie) |
| `dce28299a` | `3062d2a4f` | `getEntityUserData` names its hand-read columns through `COLUMN_MAP` |

Notable skips:

| Source | Why |
|--------|-----|
| Phase 250 (`20773d72f` … `dc0223ed0`, incl. `02c8babd2`, `b017795a1`, `6213fc005`, `7d96b855f`, `50a3f926f`) | E2E timing/scheduling tooling and performance; the WR fixes depend on the 250 features |
| Phase 251 (`9980f6a81` … `2ab1c11b7`) | CI, lint and typecheck coverage of test files; tooling, no runtime correctness, long chain through `main.yaml` |
| `4c43b4865`, VoiceOver tests (`7b76a4eaf` … `615654618`) | stack-slot feature and an opt-in macOS project |
| `7687454f8`, `0c07cbea5`, `26dc49800`, `62c11f701` (253-01 / 254-04) | contestant reach proof: a feature with its follow-ups |
| `886c262bc` and its test (253-02) | dev-seed portrait feature |
| 253-03 refactors (`285176705`, `cebfa30e`, `da28a2bea`), 254-04 `5269442df`, 254-10 (`832629660`, `f1e55291d`) | refactors and a feature, no defect |
| `39f1d42e1` (253-04) | lints the Edge Functions tree and clears 33 errors across 18 files: a tooling sweep that would conflict with this branch's Edge Function edits |
| 254-03 (`880f93857`, `0381e5605`, `263c6a13a`, `748ea37fd`) | lint-schema / CI diagnostics, tooling |
| 254-06 `7d4f25b14`, 254-07, 254-08, 254-09, 254-12 | seed date anchoring, external-id prefix, `getLinkText` via tldts, lint-disable cleanup, pre-commit runner: features and refactors |
| Phase 255 (`634b0053d` … `71ac716ce`) | repo-wide comment sweep and its report-only check |
| `8263fd868`, `92dd475e9` | test style |

## Gates (final tree, after the picks)

| Gate | Result |
|------|--------|
| `yarn install` | exit 0, lockfile unchanged |
| `yarn build` | exit 0 |
| `yarn db:reset` | exit 0 (00001–00041 applied) |
| `yarn workspace @openvaa/supabase test:db` | PASS, 102 files, 4806 tests (before the across fix: 91 red) |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn assert:migrations-frozen` | 41 migrations match the manifest |
| `yarn db:lint:sql` | exit 0; 0 errors, 3 advisor warnings (unindexed FKs `constituency_group_constituencies.constituency_id`, `election_constituency_groups.constituency_group_id`, `nominations.created_by`, all base tables) |
| `yarn db:types` | after `fbded15ce` it differed (the mis-merged line), committed as `a5c60f844`; on the final tree, on a fresh reset, no diff. (Run after `test:db` without a reset it picks up the `test_` helpers that pgTAP leaves installed.) |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings (5 errors before `53b5654e2`) |
| `yarn typecheck` | exit 0 |
| `yarn lint:check` | exit 0 (warnings only, pre-existing in dev-seed and the frontend) |
| `yarn format:check` | exit 0 (2 files before `53b5654e2`) |
| `yarn test:unit` | exit 0. `labelWrap.test.ts` is green here (2 tests): the known red is gone on this base. (3 frontend reds before `83c2c6c6b`) |
| dev-seed integration (`DEV_SEED_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/dev-seed test:unit`, CI env) | 85 files, 1392 tests passed |
| frontend writer integration (`vitest run supabaseDataWriter.integration supabaseAdminWriter.integration`, CI env with `CONTESTANT_WRITER_INTEGRATION_REQUIRED=1`, `ADMIN_WRITER_INTEGRATION_REQUIRED=1`) | 2 files, 43 tests passed. As in CI, the stack must be started with `PUBLIC_PROJECT_ID` exported and `functions/.env` copied from `.env.example`; without them four `account-access` cases answer 500 (`ERR_ENV_UNCONFIGURED`), an environment condition, not the tree |

## E2E

Baseline: the base's Phase 246 full-run expectation, `admin-content/phases/246-question-editor/evidence/246-18-expected.json` at `f297d2c68`: 1114 tests in 140 projects (`245-full` 1088 + 26). The admin-content STATE's last full run on record is `245-full` (1088 at `fc16f81ce`); 246-18 committed its expectation before running, so 1114 is the figure for the base's tree. This branch adds six tests of its own: `auth-service-contract` 2 → 8, `tenant-redirect-wildcard.spec.ts` (Phase 264; its earlier full runs `266-full` and `267-full` counted 1034 = akita's 1028 + those 6). The picks add five: `cold-entry-dataroot` +2 (expired-session data request; intro step list), `invitation-landing` +3 (Continue before hydration; scripts never start; no JavaScript). Expected 1114 + 6 + 5 = 1125; per project in `E2E-EXPECTED.json` (generated from the base's file plus those three deltas; the `auth-service-contract` delta was added after the run showed it, the first draft having taken "this branch adds no test" at its word).

| Run | HEAD | Wrapper exit | Result | Void | Against expectation |
|-----|------|--------------|--------|------|---------------------|
| `tests/e2e-runs/restack-mt-full` | `cceab5870` | 0 | 1125/1125 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run (1.0 h, 140 projects) | no | equal in every one of the 140 projects |
| `tests/e2e-runs/restack-mt-full-consent-free` (`PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`, `--project analytics-consent-free`) | `cceab5870` | 0 | 7/7 passed | no | equal to `267-full-consent-free` (7) |

Both runs on a database reset (`yarn db:reset`) before the full run; the wrapper's closing restore was ok.

# On v2.20 (2026-12-24)

`feat/multi-tenant-foundations` taken over the merge of #961 (`feat/voter-production-readiness`), as its handout asked.

| What | Ref |
|------|-----|
| Old base, old head | `1fe3f8ec2f`, `1c2d0f0ad0` (tag branch `backup/v2.23-pre-961`) |
| New base | `akita-ship-wip` at the top slice of v2.20 |

**Method.** The two tips were merged once, file by file (143 files in conflict), and that tree was checked. The 710 commits were then replayed on the new base, each conflict taking this branch's side, and one last commit brings the branch to the checked tree. So a commit in the middle of the range may lack v2.20's side of a file; the tip holds both.

**Migrations.** Ours are `00042` to `00052` (were `00038` to `00048`); the base ends at `00041`. `get_public_app_settings` (last in `00045`) and `account_access_mail_settings` (last in `00046`) return both sides' members. `get_public_app_branding` is dropped from `00052`, because `get_public_app_settings` answers the same and more.

**Choices.**

- No static `publisherLogo`: a project's own logo, else the OpenVAA logo.
- A test-condition variant cannot change `analytics.enabled`, `analytics.consentMode` or `analytics.visitIdMode`, nor reopen editing a project has locked. The relay and the database apply the stored values, so the browser does too.
- The Branding page is at `admin/[[project=uuid]]/(protected)/branding`, offers the project's own languages, and a save keeps the stored texts and images of languages the project does not offer.
- A signed-out request to an Admin page goes to the sign-in page without an error message.
- v2.20's nomination counts were read without a project; the three loads now pass it.

**Runs.** pgTAP 5225 in 111 files, schema equivalence, `db:lint:sql`, 51 database tests of the frontend, all unit tests, lint, typecheck and format. The five opt-in host-mode projects pass (`two-project-isolation` 9, `edge-host-mode` 6, `central-bank-id` 9, `central-recovery` 6, `admin-across-hosts` 11). The full CI run is named on #960, since this file is part of the cut.
