# Phase 255: Planning-Reference Comment Sweep and Close - Research

**Researched:** 2026-12-15
**Base:** `feat/test-speed-and-debt` at `04b6fd763` (clean tree). `origin/akita-ship-wip` also points at `04b6fd763` after a fetch today, so akita holds this branch's tip and there is nothing to integrate.
**Confidence:** HIGH for the counts (measured, reproducible with the commands given); MEDIUM for the per-batch effort (judgement rewrites).

## 1. Sources

- The gate: `.claude/skills/ship-review-stack/sources/hygiene-grep-report.sh`. Ten `git grep -I -P` patterns over `-- apps/ packages/ tests/ infra/`: two survivor rows checked on their `bare` count (occurrences not preceded by `see `), seven strip rows checked on `occ`, one report-only row (milestone-ver). Raw text, so strings, test titles and Markdown count as much as comments.
- The classifier: `scripts/lib/comment-spans.mjs` (exported `FAMILY_BY_EXT`, `commentSpans`, `inSpans`, `commentMapOf`), extracted from the skill's codemod and used by `scripts/assert-comment-hygiene.mjs` and `scripts/assert-edge-env-defaults.mjs`. Its family map has no `toml` (the codemod's copy has `toml: { hash: true }`).
- The existing codemod `.claude/skills/ship-review-stack/sources/hygiene-codemod.mjs` (dry run, § 6).
- The two todos. `chain-d-n1` wants the reference rule chained into `lint:check` after a sweep; `comment-hygiene-whole-tree-pass` lists eight frontend files (§ 3).

## 2. Census at `04b6fd763`

### Raw `git grep -P` counts (occurrences/files) per pattern and tree

Command per cell: `git grep -I -h -o -P '<pattern>' -- <tree>/ | wc -l` and `git grep -I -l -P ... | wc -l`.

| Row | apps/frontend | apps/supabase | apps/docs | packages | tests | infra | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| phase-ref (all) | 24/13 | 3/3 | 3/2 | 12/5 | 5/5 | 4/3 | 51/31 |
| phase-ref (bare, gate) | 12/8 | 3/3 | 2/1 | 7/4 | 2/2 | 1/1 | 27 |
| spike-ref (all) | 16/13 | 2/2 | 1/1 | 0/0 | 8/3 | 0/0 | 27/19 |
| spike-ref (bare, gate) | 7/4 | 2/2 | 0/0 | 0/0 | 1/1 | 0/0 | 10 |
| decision-id-long | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |
| decision-id-bare | 3/2 | 79/10 | 0/0 | 23/10 | 1/1 | 0/0 | 106/23 |
| section-anchor | 22/14 | 9/3 | 64/7 | 2/2 | 5/4 | 95/5 | 197/35 |
| planning-path | 3/3 | 3/3 | 2/2 | 3/2 | 0/0 | 9/4 | 20/14 |
| plan-number | 1/1 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 1/1 |
| milestone-ver (report) | 1/1 | 0/0 | 5/2 | 1/1 | 6/5 | 6/5 | 19/14 |
| task-id | 41/19 | 23/5 | 1/1 | 98/26 | 48/20 | 0/0 | 211/71 |
| decision-id-alpha | 1/1 | 3/2 | 0/0 | 4/3 | 0/0 | 0/0 | 8/6 |
| phase-plan-id | 52/11 | 75/14 | 0/0 | 10/4 | 8/2 | 0/0 | 145/31 |

The report itself at `04b6fd763`: 9 gate rows FAIL; planning-reference total 421, supplementary 364, union 172 files. This equals 254-13's record (the rows were equal at `01b252c07` and HEAD) except section-anchor 197 (253's 193) and planning-path 20 (19), which phase 251-253 docs added.

### Per occurrence: comment, non-comment or Markdown

Every gate-row match was classified with `commentSpans` (per-file state machine) on the file's family; `.md` files have no family. Phase and spike rows count bare occurrences only.

| Row | in a comment | non-comment (code or string) | Markdown | Total |
| --- | --- | --- | --- | --- |
| phase-ref (bare) | 19 | 2 | 6 | 27 |
| spike-ref (bare) | 9 | 1 | 0 | 10 |
| decision-id-bare | 54 | 51 | 1 | 106 |
| section-anchor | 26 | 2 | 169 | 197 |
| planning-path | 10 | 5 | 5 | 20 |
| plan-number | 1 | 0 | 0 | 1 |
| task-id | 105 | 96 | 10 | 211 |
| decision-id-alpha | 7 | 1 | 0 | 8 |
| phase-plan-id | 132 | 10 | 3 | 145 |
| **gate rows** | **363** (89 files) | **168** (54 files) | **194** (20 files) | **725** (143 files) |
| milestone-ver (report) | 7 | 6 | 6 | 19 |

Of the 363 comment occurrences, 2 are `UTF-16` (`packages/core/src/id/compareIds.ts:2`, `apps/frontend/src/lib/contexts/app/tracking/batchBuilder.test.ts:216`): a standard name the task-id row cannot tell from an id. **The sweep set is 361 occurrences in 87 files.** Every phase-plan-id hit in a comment is a genuine 15x/16x phase-plan number (no date, port or coordinate false positive). The 7 milestone-ver comment hits are tool and image versions (`playwright:v1.63.0-noble`, `# v6.1.0`) plus one in `apps/frontend/src/routes/(voters)/(located)/+layout.server.ts:8`, read during batch 04.

**The occurrences that are not comments** (168 + 194), left alone by D-02:
- Test titles and descriptions: pgTAP descriptions (`31-storage-cleanup.test.sql` alone 45: `'D-20(a): ...'`, `'D-12: ...'`; also files 15, 16, 23, 30, 67), dev-seed test titles (`'TMPL-07: ...'`, `'... (GEN-04)'`, `NF-01`), frontend guard fixture names (`'V8 — EVASION (WR-08): ...'`), `describe('... (REVIEW-RT-04)')`, `describe('... (162-REVIEW WR-02)')`, `describe('reopening the project (162.1 D-19)')`.
- Runtime strings: `apps/supabase/scripts/lint-schema.mjs:405` (`'(162-IMPLEMENTATION-BRIEF.md § 3.2, ratified at 162-03).\n'`), `tests/tests/utils/deployedTarget.ts:190` (`'See tests/README.md § Deployed smoke run.'`), the probe's `console.log('[145-03] ...')`, `infra/scripts/build-push-image.sh:148-149` (the `.planning/` refusal, a real feature), test fixtures that quote tool output (`VITE v8.3.1`, `Supabase CLI ... v2.120.0`), a regex (`/slots 2, util 75%, phases 4/`).
- Markdown: 169 of the 197 `§` are section signs in documentation (`infra/**/README.md`, the docs site's deployment pages), most of them pointing at sections of other READMEs; plus `apps/frontend/static/fonts/README.md` (phase 146, `146-05`, `D-09`), `packages/dev-seed/README.md` (`TMPL-03`, `NF-04`, `GEN-04`), `infra/README.md` (`.planning/` in prose about the build).

Consequence: comments-only, the raw `--assert-clean` cannot reach zero. After the sweep it will still fail on about 362 occurrences (168 non-comment + 194 Markdown) plus the 2 allowlisted `UTF-16`. Hence D-11/D-12 (and D-19, D-20): rule 3, a report-only comments-scoped check, is the measure, and the raw report is recorded with its residue classified.

### Not present

- `apps/supabase/supabase/migrations/`: 0 occurrences of any row. `apps/supabase/supabase/schema/`: 0. The migrations question (D-05) is a rule for the parallel branches and for any future occurrence, not a present edit.
- No `.snap`, `__snapshots__`, JSON or generated file carries a gate-row match in a comment.
- Extensions carrying matches: `ts` 119 files, `md` 23, `sql` 14, `svelte` 6, `mjs` 4, `sh` 3, `toml` 1, `tf` 1, `tfvars` 1 (any row, any class).

## 2a. Escape census at `04b6fd763` (CONTEXT D-23, D-24, D-36)

The ten gate rows miss id shapes the goal names. The rows below are CONTEXT D-23's canonical table, cited verbatim; the census, rule 3 and these numbers all use exactly these expressions (each regex over one line with `matchAll`, a hit counted as a comment occurrence when it starts inside a comment span, hash-family comments opening only at line start or after whitespace or `;`, D-25):

- G1 · phase-ref · rule 3 · `/(?<!see\s)\bphases?\s+\d+/gi`
- G2 · spike-ref · rule 3 · `/(?<!see\s)\bspikes?[\s\-/]\d+/gi`
- G3 · decision-id-long · rule 3 · `/\bD-\d{2,3}-\d{2}\b/g`
- G4 · decision-id-bare · rule 3 · `/\bD-\d{2}\b(?!-\d{2})/g`
- G5 · section-anchor · rule 3 · `/§/g`
- G6 · planning-path · rule 3 · `/\.planning\//g`
- G7 · plan-number · rule 3 · `/\bplans?\s+\d+[-.]\d+/gi`
- G8 · task-id · rule 3 · `/\b[A-Z]{2,}-\d{2}\b/g`
- G9 · decision-id-alpha · rule 3 · `/\bD-[A-Z]{1,2}\d+\b/g`
- G10 · phase-plan-id · rule 3 · `/(?<![\w.\-/:#])\d{3}(?:\.\d+)?-\d{2}\b(?![-:\d])/g`
- R1 · milestone-ver · report only · `/\bv\d+\.\d+\b/g`
- E1 · doc-name · rule 3 · `/\b\d{2,3}(?:\.\d+)*-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*\b(?:\.md)?/g`
- E2 · criterion-id · rule 3 · `/\bD\d+-C\d+\b/g`
- E3 · decision-1digit · rule 3 · `/\bD-\d\b/g`
- E4 · threat-id · rule 3 · `/\bT-\d{3}(?:\.\d+)*-\d{2}\b/g`
- E5 · ruling-word · census only · `/\b(?:ruling|decision|criterion|requirement|obligation|finding|correction|pitfall|pattern|item|question)s?(?:\s+|-)(?:\x60|\*\*)?[A-Z]{0,4}-?\d+\b|\bcriteri(?:on|a)\s+\d+/gi`
- E6 · decision-nodash · census only · `/\bD\d{1,2}[a-z]?\b/g`
- E7 · task-1digit · census only · `/\b[A-Z]{2,}-\d\b/g`
- E8 · lettered-id · census only · `/\b[A-Z]\d+\([a-z]\)/g`

Measurement script (planner scratch, re-run for this section): a copy of the comment-span state machine of `scripts/lib/comment-spans.mjs` with the D-25 opener rule, `ROWS` checked equal to the table above,, over `git ls-files -- apps/ packages/ tests/ infra/` minus the generated trees; the gate rows reproduce § 2 exactly (363 in comments, 168 non-comment, 194 Markdown).

Escape-row hits in comments: **355**, of which **251 genuine on 162 distinct lines in 64 files** and **104 allowlisted** (D-24).

| Escape row | Scope | Comment hits | Genuine | Allowlisted |
| --- | --- | --- | --- | --- |
| E1 doc-name | rule 3 | 45 | 45 | 0 |
| E2 criterion-id | rule 3 | 2 | 2 | 0 |
| E3 decision-1digit | rule 3 | 1 | 1 | 0 |
| E4 threat-id | rule 3 | 17 | 17 | 0 |
| E5 ruling-word | census only | 130 | 120 | 10 |
| E6 decision-nodash | census only | 41 | 35 | 6 |
| E7 task-1digit | census only | 96 | 8 | 88 |
| E8 lettered-id | census only | 23 | 23 | 0 |

Per batch (gate-row occurrences from § 3; escape rows as genuine lines / files; files new to the batch; the batch's source files in all):

| Batch | Gate occ | Escape lines | Escape files | New files | Files |
| --- | --- | --- | --- | --- | --- |
| 03 | 76 | 66 | 11 | 1 | 14 |
| 04 | 35 | 26 | 17 | 9 | 30 (incl. `(located)/+layout.server.ts`, milestone tag) |
| 05 | 50 | 20 | 6 | 0 | 7 |
| 06 | 87 | 7 | 6 | 0 | 13 |
| 07 | 74 | 14 | 10 | 4 | 23 |
| 08 | 39 | 29 | 14 | 6 | 21 |
| **Total** | **361** | **162** | **64** | **20** | **108** |

The twenty new files:
- 03: `apps/frontend/src/lib/api/adapters/supabase/utils/parseJsonbColumn.test.ts`
- 04: `apps/frontend/src/hooks.client.ts`; `apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.svelte` (A); `apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.svelte`; `apps/frontend/src/lib/components/constituencySelector/SingleGroupConstituencySelector.svelte`; `apps/frontend/src/lib/contexts/utils/settingsOverlay.svelte.ts`; `apps/frontend/src/lib/dynamic-components/feedback/popup/FeedbackPopup.svelte`; `apps/frontend/src/lib/dynamic-components/survey/banner/SurveyBanner.svelte`; `apps/frontend/src/lib/supabase/job.test.ts`; `apps/frontend/src/lib/utils/settings.test.ts`
- 07: `packages/dev-seed/src/emitters/latent/centroids.ts`; `packages/dev-seed/src/templates/e2e/perm/perm-hide-category-tags.ts`; `packages/dev-seed/src/templates/e2e/perm/perm-hide-election-tags.ts`; `packages/dev-seed/tests/template/permittedKeys.test.ts` (A)
- 08: `tests/tests/fixtures/contestant/perm-l10n.ts`; `tests/tests/fixtures/shared/theme.fixture.ts`; `tests/tests/specs/admin/admin-access.spec.ts`; `tests/tests/utils/axeScan.ts`; `tests/tests/utils/rawKeyScan.ts`; `tests/tests/utils/testKeys.ts`

Overlap with the parallel branches grows by two files, both A (`LanguageSelector.svelte`, `permittedKeys.test.ts`): 24 of the 108 files in all.

Files the checker named and where the canonical rows reach them: `admin-access.spec.ts` (E1 `158-ADMIN-BASELINE.md`), `rawKeyScan.ts` (E5 `finding F2`), `perm-hide-election-tags.spec.ts` (E5 `finding F9`; already in batch 08), `settingsOverlay.svelte.ts` (E5 `Pattern 3`), the dev-seed latent emitter `centroids.ts` (E5 `Pattern S-1`, `Pitfall-1`), `axeScan.ts` (E5 `criterion 6`), `parseOutcome.test.ts`, `appGates.test.ts` and the singleton guard (E1, E5, E8; already in batches 03 and 04). The `bind: keep — Pattern N` annotations in five `.svelte` files cite a numbered pattern list in a phase document and are genuine: the marker stays, the pattern number goes. Left to reading (D-35): one-letter-prefix ids such as `S-5` in `latent/project.ts:212` and `L-2` beside `Pattern 3`; the batch executor rewrites them when it reads the block.

Allowlisted (104): task-1digit `UTF-8` 19, `CG-1` 17, `CG-2` 15, `AA-1` 9, `EL-1` 9, `EL-2` 7, `NET-1/2/3` 5, `BA-1` 2, `MULTITEXT-1/2` 4, `SW-1` 1; decision-nodash `D3` 4, `D5` 1, `D8` 1; ruling-word `item 2` 4, `Question 1`/`Questions 1` 2, `Question-10`/`question-10` 2, `question 294` 1, `QUESTIONS q1` 1. The singleton guard's `D1`/`D4` near line 284 are counted genuine (they sit in a narrative block the sweep rewrites).

## 3. Batches (file lists, comment occurrences, overlap)

Overlap: each file's presence in `git diff --name-only $(git merge-base HEAD origin/<b>) origin/<b>` after `git fetch` today. V = `origin/feat/voter-production-readiness` (v2.20, tip `6d773006b`, 697 files changed since its merge base `990f5f4ee`), A = `origin/feat/admin-content-editing` (v2.21, `93b14db25`, 606 files since `42560169a`), M = `origin/feat/multi-tenant-foundations` (`4a95dcd7c`, 454 files since `146c14b1d`). File-level only; plan 02's `simulate` measures the conflict hunks.

| Batch (plan) | Scope | Files | Occ | V | A | M | Any |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 03 | `apps/frontend/src/lib/_guards`, `apps/frontend/src/lib/api` | 13 | 76 | 1 | 1 | 2 | 3 |
| 04 | the rest of `apps/frontend` | 20 | 35 | 2 | 6 | 1 | 7 |
| 05 | `apps/supabase` functions, `scripts/`, `config.toml` | 7 | 50 | 0 | 1 | 2 | 2 |
| 06 | `apps/supabase/supabase/tests/database` (pgTAP) | 13 | 87 | 0 | 0 | 0 | 0 |
| 07 | `packages/` | 19 | 74 | 7 | 0 | 2 | 7 |
| 08 | `tests/`, `infra/` | 15 | 39 | 3 | 0 | 0 | 3 |
| **Total** | | **87** | **361** | 13 | 8 | 7 | 22 |

With the escape rows (§ 2a, re-measured with CONTEXT D-23's canonical table) the batches become: 03 14 files, 04 30, 05 7, 06 13, 07 23, 08 21; 108 files in all, 24 overlapping the parallel branches.

Batch 03 files (occ, overlap): `_guards/eslint-adapter-singleton-guard.test.ts` 20; `_guards/eslint-parse-posture-guard.test.ts` 17; `api/adapters/supabase/supabaseAdapter.concurrency.test.ts` 13 (M); `api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` 7 (V, M); `api/adminWriter.ts` 4 (A); `api/adapters/supabase/utils/parseOutcome.test.ts` 3; `api/utils/isValidResult.test.ts` 3; `api/adapters/supabase/utils/parseJsonbColumn.ts` 2; `api/dataProvider.test.ts` 2; `api/utils/isValidResult.ts` 2; `api/adapters/supabase/utils/convertFilterValue.test.ts` 1; `api/adapters/supabase/utils/parseOutcome.type.ts` 1; `api/utils/auth/fetchJwksLeakSafe.ts` 1. Read for the whole-tree todo: `_guards/eslint-adapter-boundary-guard.test.ts` (no gate match today) and `api/README.md` (Markdown, no gate match today).

Batch 04 files: `lib/contexts/tests/noDataRootDerivedAlias.test.ts` 7; `lib/server/admin/features/adminJobLifetime.test.ts` 4; `lib/contexts/utils/questionRollup.ts` 3; `lib/admin/components/jobs/FeatureJobs.svelte.test.ts` 2 (A); `lib/components/input/Input.svelte.test.ts` 2; `routes/admin/(protected)/argument-condensation/+layout.ts` 2; `routes/admin/(protected)/question-info/+layout.ts` 2; and 1 each in `lib/admin/components/jobs/FeatureJobs.svelte` (V, A), `lib/auth/getUserData.ts`, `lib/contexts/contestant/contestantContext.svelte.ts`, `lib/routes/appGates.test.ts` (A), `lib/routes/routeConsistency.test.ts` (A, M), `lib/server/admin/requireAdminAction.ts`, `lib/server/admin/requireAdminIdentity.ts`, `lib/supabase/server.test.ts`, `routes/(voters)/(located)/+layout.svelte` (V), `routes/+layout.ts`, `routes/admin/(protected)/jobs/+page.svelte` (A), `routes/admin/(protected)/jobs/jobsPage.svelte.test.ts` (A), `routes/api/admin/jobs/adminJobsAuthorization.test.ts`. Excluded: `lib/contexts/app/tracking/batchBuilder.test.ts` (`UTF-16` only).

Batch 05 files: `apps/supabase/scripts/lint-schema.mjs` 19 (A, M); `supabase/functions/send-email/flowConformance.test.ts` 18; `send-email/index.ts` 4; `send-email/templateVars.test.ts` 3; `send-email/templateVars.ts` 3; `supabase/config.toml` 2 (M); `functions/identity-callback/verificationLogPrivacy.test.ts` 1.

Batch 06 files (`apps/supabase/supabase/tests/database/`): `16-anon-visibility` 18; `15-visibility-flags` 17; `30-closed-project` 9; `31-storage-cleanup` 9; `27-parent-nomination-queue` 7; `04-admin-crud` 6; `26-uniqueness-keys` 6; `01-tenant-isolation` 4; `08-triggers` 4; `06-storage-rls` 2; `23-nominations-write` 2; `32-level1-confirmation-flow` 2; `11-question-rpcs` 1 (all `.test.sql`). The branches touch other pgTAP files (V 3, A 6, M 23) but none of these 13.

Batch 07 files: `dev-seed/tests/projectScopingGate.test.ts` 33; `dev-seed/src/supabaseAdminClient.ts` 6 (V); `dev-seed/tests/edgeEnvDefaultsGate.test.ts` 5; `dev-seed/src/writer.ts` 4 (V); `dev-seed/src/templates/e2e/perm/perm-closed-project.ts` 3 (V); 2 each in `app-shared/src/data/schemas/storedSettings.schema.ts` (V, M), `argument-condensation/src/core/condensation/condenser.ts`, `dev-seed/src/template/schema.ts`, `dev-seed/src/template/types.ts`, `dev-seed/tests/ciSecretScanFlags.test.ts`, `dev-seed/tests/integration/default-template.integration.test.ts` (V), `dev-seed/tests/supabaseAdminClient.test.ts`, `dev-seed/tests/writer.test.ts`, `shared-config/prettier.config.mjs`; 1 each in `app-shared/src/data/schemas/storedSettings.schema.test.ts` (V, M), `app-shared/src/logging/logger.test.ts`, `dev-seed/src/templates/index.ts` (V), `dev-seed/tests/auditBaselineShape.test.ts`, `question-info/src/core/infoGeneration.ts`. Excluded: `core/src/id/compareIds.ts` (`UTF-16` only).

Batch 08 files: `tests/tests/setup/shared/assertTeardown.ts` 11; `tests/tests/helpers/navigation.ts` 6; `tests/tests/specs/a11y/a11y-smoke.spec.ts` 4 (V); `tests/tests/setup/shared/setupFromTemplate.ts` 3 (V); 2 each in `tests/tests/specs/_probes/defaultTemplateResults.probe.spec.ts`, `tests/tests/specs/storage/storage-cleanup.spec.ts`, `tests/tests/specs/voter/eperm07-term-trigger.spec.ts`, `tests/tests/support/preflight.ts`; 1 each in `tests/scripts/e2e-run.sh`, `tests/tests/fixtures/shared/popupNotice.fixture.ts`, `tests/tests/setup/shared/base.teardown.ts`, `tests/tests/specs/perm/perm-hide-category-tags.spec.ts`, `tests/tests/specs/perm/perm-hide-election-tags.spec.ts`, `tests/tests/specs/voter/voter-journey.spec.ts` (V), `infra/scripts/build-push-image.sh`.

The whole-tree todo's eight files: six are in batches 03 and 04 (`supabaseAdapter.concurrency.test.ts`, `supabaseDataProvider.test.ts`, `parseOutcome.type.ts`, `Input.svelte.test.ts`, `adminJobLifetime.test.ts`, `routeConsistency.test.ts`); the boundary guard and the API README carry no gate match today and are read in plan 03.

Restack picture: the parallel branches are each about 450-700 files away from their merge base; 22 of the 87 swept files are among them. Their own tips carry their own references (a six-row raw count of about 700-720 each), so after the restack each branch still sweeps what it wrote itself; the census and rule 3 tell them where.

## 4. Line citations into swept files

`basename:<digits>` citations across `apps packages tests infra scripts`: `e2e-run.sh` 50, `+layout.svelte` 7, `+page.svelte` 6, `voter-journey.spec.ts` 3, `parseOutcome.test.ts` 2, `+layout.ts` 2, `writer.ts` 1, `supabaseAdminClient.ts` 1, `setupFromTemplate.ts` 1, `schema.ts` 1 (basename matches; some name other files of the same name). A rewrite that changes a block's line count in such a file shifts the cited lines below it, hence D-04.

## 5. Proving "comments only"

Prototyped today (scratch script, repository root resolution through `createRequire`; TypeScript 6.0.3, Svelte 5.57.1, yaml 2.9.1 resolve from the root):
- TypeScript printer with `removeComments: true` on `apps/frontend/src/lib/contexts/utils/questionRollup.ts`: a rewritten docblock prints equal; an appended statement prints different.
- `svelte/compiler` `compile` on `apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte` (client and server, `runes: true`, fixed `cssHash`), output printed comment-free: a changed `//` comment and an added `<!-- -->` both compare equal. `compile` must be read as `module.compile ?? module.default.compile` when imported from the resolved path.
- `.mjs` resolution: a script outside the repository cannot `import 'typescript'`; resolving with `createRequire(<repo>/package.json)` works.
- Not installed: `shfmt`, `terraform`. So shell, TOML and Terraform are compared on comment-stripped text (plus `bash -n` for shell). Only 2 shell files and 1 TOML file are in the sweep set.

Hazards the AST comparison does not see, handled by D-06's directive multiset: ESLint directives (their rule lists; the ` -- ` description may lose a reference), `@ts-expect-error`, `svelte-ignore`, `svelte-warning: accepted`, JSDoc type expressions in `.mjs` files (type-checked), shebangs.

## 6. Why a ledger and not only a codemod

The skill's codemod, dry-run today (`--quiet`): 3273 files scanned, 50 would be rewritten, 115 rule hits against 414 residue items (134 not-a-comment-span, 208 Markdown, 38 todo-class, 19 unstrippable anchors, 8 attributive, 7 milestone). It predates the three supplementary rows (no phase-plan-id rule, task-id only for three or more letters, no alpha decision ids), so it covers under a third of the 361. The skill's own lessons say a mechanical strip leaves prose that reads as garbage (lesson 22: 72 broken comments after an all-clear) and that 16 % of phase references are attributive. The rewrites are therefore judgement work, done once by the batch executors; what must be mechanical is their **replay** on the branches that edit the same files. A content-addressed ledger extracted from the batch commits gives that without hand-merging hunks, and the `resolve` mode turns each sweep-versus-branch conflict into a clean merge whenever the branch left the comment as written.

## 7. The guard

- `scripts/assert-comment-hygiene.mjs` (rules 1 and 2) is chained in `lint:check`, pinned by `packages/dev-seed/tests/ciTypecheckGate.test.ts:63-74` (membership and the `COMMENT HYGIENE GUARD` header), self-tested against `scripts/fixtures/assert-comment-hygiene.input.{ts,svelte,sql,sh,mjs,yaml}` with `.expected.*.violations`, excludes `apps/supabase/supabase/migrations/` and two vendored files by name, scans `apps packages tests infra` with fixed roots and no scan-narrowing flag. Its header records the precedent of adding a rule to this guard only once the sweep has taken the tree to zero (rule 2, phase 152).
- Its "standing prohibition" concerns rules about dashes; a reference rule is not one, so the prohibition stays as written.
- Its self-test is not run by any unit test or CI step today; plan 09 adds a `scripts/tests/` case that runs it.
- Shared family map: adding `toml` affects the two consumers (`assert-comment-hygiene.mjs`, `assert-edge-env-defaults.mjs`); TOML files under the scan roots are few (`apps/supabase/supabase/config.toml` and the functions' config, if any). Measured in plan 09.

## 8. Pitfalls

1. Comment text that a test reads: some unit tests read other files' source (guards that assert a docstring exists, `COMMENT HYGIENE GUARD`, `svelte-warning: accepted` lines). The workspace unit tests are the gate; a red one means the rewrite changed text a test pins, and the rewrite is adjusted, never the test.
2. `edgeEnvDefaultsGate.test.ts` and `scripts/assert-edge-env-defaults.mjs` exclude comments structurally because phase 155 wrote docstrings quoting the forbidden pattern; rewriting those docstrings must keep them comments.
3. Prettier wraps: a shortened comment may make Prettier rejoin lines; `yarn format:check` is a batch gate, and `prettier --write` on the batch's files is allowed (it changes whitespace only, which the proof tolerates).
4. Rule 2 of the guard (forced line breaks): a rewritten multi-line comment must keep each line ending in terminal punctuation or run on; `yarn assert:comment-hygiene` is a batch gate.
5. A `see phase N` pointer added by a rewrite counts as a survivor and is allowed, but an attributive one is not grammatical (D-03 d).
6. The census and the proof read the working tree; run them on a clean tree apart from the batch's own edits.

## 9. Operator questions

**Answered 2026-12-15** by the orchestrator under the operator's standing "low-attention defaults" instruction (CONTEXT D-19..D-22): 1 as planned; 2 by option (a), rule 3 as a report-only, unchained script `scripts/report-planning-refs.mjs` with enforcement filed as a todo; 3 as planned. The questions as asked:

1. **SC1's measure.** Comments only, the raw `hygiene-grep-report.sh --assert-clean` stays red by about 362 non-comment and Markdown occurrences plus 2 `UTF-16`. The plans take SC1 as met when rule 3 of the chained guard (the roadmap's "or the chain-d-n1 scan") reports zero and the raw report's residue is classified. The alternative is a further phase that rewrites test titles, pgTAP descriptions, runtime strings and Markdown docs (test identities change, so the full run's title pins change).
2. **Chaining rule 3 now.** Once rule 3 is in `lint:check`, each parallel branch's `lint:check` is red after its restack until it sweeps the references it wrote itself (census and rule 3 list them; the ledger replays this phase's rewrites). Planned: chain it (the todo's purpose). The alternative is to land rule 3 report-only until those branches have restacked.
3. **The skill's report.** `.claude/` is not edited here; plan 10 files a todo to give `hygiene-grep-report.sh` a comments-only mode so the skill's gate and rule 3 agree.

## Validation Architecture

| Property | Value |
| --- | --- |
| Framework | Node scripts with fixture self-tests (`tools/*.mjs --self-test`), Vitest (workspaces, `tests/`, `scripts/`, `infra/`), pgTAP (`yarn workspace @openvaa/supabase test:db`), Playwright through `tests/scripts/e2e-run.sh` |
| Quick run | `node <tools>/comments-only.mjs --base <plan base> -- <paths>` and `node <tools>/census.mjs --assert-zero -- <paths>` (seconds) |
| Per batch | the tree's build, typecheck, lint, format, unit tests, `yarn assert:comment-hygiene` |
| Full | `yarn lint:check`, `yarn test:unit`, `test:db`, and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/255-final --no-db-reset --no-watch --vite-debug` |

Requirement to test map:
- SC1 (zero references beyond the bare form): `census.mjs --assert-zero` per batch; rule 3 as `yarn report:planning-refs`, report-only (fixtures red first, self-test in the unit suite, planted violation red then restored); the raw report recorded with residue classified.
- SC2 (only comments change; gates and full run green): `comments-only.mjs` per batch (red first on planted string, code and directive edits in its own fixtures); the batch gates; `ledger.mjs verify` over the whole phase; `255-final` against `254-final` with deltas 0.
- Restack reproducibility: `ledger.mjs --self-test` (temp repository: replay, idempotence, drift, conflict resolution); `ledger.mjs simulate` against the three origin refs per batch and at the end.
