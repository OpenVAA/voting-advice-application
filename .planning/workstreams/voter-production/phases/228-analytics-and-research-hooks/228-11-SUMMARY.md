---
phase: 228-analytics-and-research-hooks
plan: 11
subsystem: quality
tags: [quality, gates, hygiene, checklist, analytics-lens, ANLT-01, ANLT-02, ANLT-03]
requires: ["228-10"]
provides:
  - "Comment hygiene, invariant greps, checklist and analytics-lens dispositions for the phase diff (08d7ec66d..62b1bfa87)"
  - "Local gate results on the phase's last commit"
affects: [228-12, 228-13]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified: []
decisions:
  - "The phase base is 08d7ec66d (last pre-execution commit). The plan's formula gives 2bdf85661 (the plans commit); the two have the same tree under apps, packages, tests and infra, so every comparison is the same from either"
metrics:
  duration: ~35 min
  completed: 2026-12-21
  tasks: 2
  files: 0
---

# Phase 228 Plan 11: Quality pass and local gates Summary

The phase diff reads cleanly: comment hygiene, the destructuring rule, the results-navigation invariants, the code-review checklist and the five `anl-*` criteria. Nothing needed a fix, so this plan makes no product commit. Every local gate is green on `62b1bfa87`, the phase's last commit (tree clean). No E2E run was made; delta 0.

## Task 1: hygiene, invariants, checklist, analytics lens

**Phase diff:** `git diff 08d7ec66d..62b1bfa87 -- apps packages tests infra`, 66 files, +2124/-192. `git diff --exit-code 2bdf85661..08d7ec66d -- apps packages tests infra` exits 0, so the plan's own base formula gives the same diff.

**Comment hygiene.** I read every comment the diff adds or changes, in the non-test source, the tests and the docs-component docblock. That covers TSDoc on the new exports, the `relay.ts` / `batchBuilder.ts` / root-layout inline notes, the `ResultsPreview` `### Tracking events` docblock, the privacy page's `<!-- -->` docblock and inline note, the test-file headers and the `relayCapture` fixture header. None of them has historical narrative, a planning reference other than the bare `see phase 228`, or text addressed to the reviewer. A grep of added comment lines for `previous|used to|no longer|instead of|phase|spike|D-NN|review|TODO|FIXME|fix` finds only present-tense text. Its one `no longer` describes current behaviour: "a kept name the deployment no longer defines reads as no condition".

`hygiene-grep-report.sh --save-baseline` was run at HEAD and at `08d7ec66d` (temporary worktree, removed). The TSVs differ in one row only:

| Row | Base | HEAD | New occurrences |
| --- | ---- | ---- | --------------- |
| `phase-ref` (occ, files) | 35, 21 | 37, 23 | `relay.ts` "…in visit-id mode none too; see phase 228." and `settings.ts` "…call this without a condition (see phase 228)." Both are the sanctioned form |
| `phase-ref` bare | 8 | 8 | none. These are the same tree-wide rows that predate the phase |

Every other row is identical. `yarn assert:comment-hygiene` exits 0.

**Invariant greps** (phase diff, added lines):

| Check | Result |
| ----- | ------ |
| Destructured `research` / `appSettings` / `dataRoot` / `resultsPreviewOpen` / `resultsPreview` from `voterCtx`, `ctx`, `appCtx`, `getVoterContext()`, `getAppContext()` | none. The root layout destructures only the stable `applyResearchParams` (an arrow field, documented as detachable) beside the existing stable members. `ResultsPreview` destructures `t` and `track` (stable) and reads `voterCtx.resultsPreviewOpen` in place. The privacy page reads `ctx.research.testCondition` / `ctx.research.holdsTrackingId` in place, with the "never destructure" note |
| `dataRoot` alias | none added |
| `view-transition-name` | none in the diff (the plan's verify grep is empty) |
| `D-NN`, `.planning/` in added lines | none |
| Load files: `(located)/+layout.ts`, `nominations/+layout.ts`, `selectionData.ts` | unchanged since the base. `(located)/layout.tracking.test.ts` passes 5/5 in `yarn test:unit`. The research parameters are read in the root layout's `afterNavigate` and in the app context's field initializer (`page.url.search`), never in a load |
| New catalogue keys | `privacy.analytics.testCondition` and `privacy.analytics.trackingId` in all seven `privacy.json` (da, en, et, fi, fr, lb, sv). `translationKey.ts` gained 2 lines. `assert:i18n-catalog-namespaces` and the completeness unit test are green |
| `tests/tests/utils/privacyAllowlists.ts` | unchanged |
| Migrations / `packages/supabase-types` / `apps/supabase` | unchanged (`git diff --stat` empty) |
| Relay route, `pageviewRoutes.ts`, `sendPolicy.ts`, `relayTransport.ts` | unchanged. The relay re-parses with the shared `parseBatch`, and no new route |

**Checklist** (`.agents/code-review-checklist.md`, phase diff):

| Item | Disposition |
| ---- | ----------- |
| Solves the issue | met. ANLT-01: four preview events in the vocabulary (228-02) and emitted by `ResultsPreview` (228-08); weight events kept from 225. ANLT-02: `testConditions` stored member and lookups (228-03), the research session and the condition-aware merge (228-06), wired into the app context and root layout (228-07), the `testCondition` batch field (228-04, 228-05). ANLT-03: the `trackingId` session key, batch field and relay stamping (228-04..07), and the survey's `{trackingId}` (228-07). The privacy notice (228-09) and docs (228-10). Browser proof is plan 12's |
| OWASP | met. Both URL parameters are admitted only as `[A-Za-z0-9_-]{1,64}` tokens: a test condition also only by an own key of the stored map (`Object.hasOwn`, so `__proto__` / `hasOwnProperty` cannot match). The relay re-checks the shape and refuses a malformed body with 400. The survey substitution inserts only a token or a UUID, so no `$`-pattern or URL injection is possible. A variant is validated by the strict stored schema before it applies. The tracking id is never the PostHog `distinct_id`, and `$process_person_profile: false` is kept. No new endpoint, storage bucket or RLS surface. The accepted residuals (shape-only relay check, parameters left in the address bar) are recorded in 228-PRIVACY-REVIEW.md |
| Code style guide | met. Lint, format and svelte-check are clean (gates below) |
| No `any` | met. No `any`, `eslint-disable`, `@ts-ignore` or `@ts-expect-error` added. The two casts (`settings.ts` variant merge, provider return) carry a `reason:` line |
| No repetition | met. One token rule: `TEST_CONDITION_NAME_PATTERN` in app-shared, `ID_PATTERN` in the frontend analytics constants, with the pattern's docblock stating they must be equal. The notification localisation was extracted into `#localizeNotifications` and serves both the root and the variants. The once-only latch is one module (`previewEvents.ts`). `sessionStorageState` gained an option rather than a second helper |
| New entities documented | met. TSDoc on every export (`testConditions.ts`, `researchSession`, `PersistedStateOptions`, `SurveyLinkInputs`, `markOnce`, the batch fields, `AppContext.research` / `applyResearchParams`, the tracking-service inputs). The `ResultsPreview` docblock lists its four events, and its generated docs page was regenerated (228-10) |
| Repo docs updated | met (228-10). Developers' analytics and app-settings pages, publishers' app-settings page, the generated `ResultsPreview` page, and the "what data should be collected" page |
| Tracking events | met. See the lens table below |
| Svelte component guidelines | met. No new component. `ResultsPreview` keeps its props and root. The tracking is in two `$effect`s with `untrack` around `track`, and in two handlers |
| Errors handled and logged | met. An invalid stored map or variant parses as absent (caught per condition). A variant whose merged layer fails the schema leaves the base settings. A non-token stored value reads as nothing. An empty batch field is treated as absent, so it cannot lose a batch. There is nothing new to log: each failure path degrades to "no condition" or "no tracking id" by design |
| Failing checks | none (gates below) |
| Shared dependents unaffected | met. The contestant and admin contexts only declare the two inherited members. `sessionStorageState` defaults to `persistDefault: true`, which keeps its existing callers' behaviour. `mergeInitialAppSettings` without a fourth argument is unchanged. The privacy page's markup is unchanged without research state (unit-tested). `parseBatch` callers see the same shape when no field is sent |
| WCAG A/AA | met. The two new privacy lines are plain paragraphs under the existing heading. The `ResultsPreview` toggle and chips keep their names, roles and `aria-expanded`, and the axe unit cases of both are green. No new interactive element |
| Keyboard and screen reader | met. No new control. The toggle and the chips call the same handlers with tracking added |
| No hard-coded locale | met. No `'en'` in the non-test source diff |
| Tests assert behaviour | met. The tests use event fixtures and per-case inputs. No repo-wide counts, no version pins, and no assertions on comment wording |
| Docs where necessary | met (228-10) |
| Comment hygiene | met (above) |
| Clean history / no self-fixes | open for the stack cut. In-phase: `9fb475f16` (a catalogue `Fields` drift fix ahead of 228-02) and the RED/GREEN `test[package]`/`feat[package]` pairs of 228-03. They are to be squashed into their features when the branch is cut into review PRs |
| Formatting-only commits | n/a. None |
| `[db]` tag | n/a. No migration. `[package]` tags are on the 228-03 app-shared commits |
| E2E: fixture size, single-spec steps | met. `relayCapture.fixture.ts` changed by 6 lines (two typed optional members and the header) |
| Supabase adapter | met. `#localizeNotifications` is a private method of the existing provider class. No query, mapping or session change |
| Supabase backend / Edge Functions | n/a. Untouched |

**Analytics lens** (`anl-*`, against the approved 228-PRIVACY-REVIEW.md):

Affordances:

| Affordance | Event | Attributes | In `SENSITIVE_EVENTS` | Disposition |
| ---------- | ----- | ---------- | --------------------- | ----------- |
| Preview toggle, voter opens | `resultsPreview_open` | `{trigger: 'voter'}` | no | met. `toggle()` in `ResultsPreview.svelte` |
| Preview toggle, voter closes | `resultsPreview_close` | `{}` | no | met. `toggle()` |
| Preview auto-opens at the threshold | `resultsPreview_open` | `{trigger: 'auto'}` | no | met. `$effect` on `open && resultsPreviewOpen === null`, latched once per document (`markOnce('auto')`) |
| Preview first has results | `resultsPreview_shown` | `{answerCount}` | no | met. `$effect` on `open && reached && top.length > 0`, latched once per document. `open` is read first, so a closed strip computes no matches |
| Preview chip opens an entity | `resultsPreview_entity` | `{entityType, score}` | **yes** | met. `openEntity()`. `score` is `Match.score` (`Math.round`), a whole 0..100 matching the schema's `int().min(0).max(100)`. Sent only for a match (`if (matchResult)`) |
| Question weight set / reset | `answer_setWeight` / `answer_resetWeight` | `{questionId, weight}` / `{questionId}` | yes | met, unchanged since Phase 225 |
| `?testCondition=` / `?trackingId=` link | none (batch fields, not events) | — | — | met. They are recorded as envelope fields on the batches, not as an event |

Events and batch fields:

| Item | `anl-schema` | `anl-sensitivity` | `anl-gates` | `anl-contestant-admin` |
| ---- | ------------ | ----------------- | ----------- | ---------------------- |
| `resultsPreview_open` | strict member, fixture, catalogue row, PostHog list | not sensitive: no answer, match or filter data | via `track` → `maySendEvents` | voter-only |
| `resultsPreview_close` | strict member with `NO_ATTRIBUTES`, fixture | not sensitive | same | voter-only |
| `resultsPreview_shown` | strict member (`NumAnswersSchema`), fixture | not sensitive: a count, no answer | same | voter-only |
| `resultsPreview_entity` | strict member (`EntityTypeSchema`, int score), fixture | sensitive (in the set and in `posthog-read.sh`'s list). No name or id. Score allowed by D-02 | same. The visit id is dropped in consent-free mode by `mayAttachVisitId` | voter-only |
| `testCondition` batch field | strict `BatchSchema` member (`ID_PATTERN`), re-parsed by the relay, stamped by `buildEvent`, never in `attributes`, never on the pageview | a group label, not an opinion | read only when `sendEvents` (`maySendEvents`); omitted from pageview-only batches | rides on any app's events in a tab that holds it, under the same policy and contestant opt-out |
| `trackingId` batch field | same | approved exception (D-08): on sensitive events in consent-free mode. Not an attribute, not `distinct_id`. Per the lens's "Not a finding" | approved exception (D-08, D-12): sent in visit-id mode `none`. Still only under `maySendEvents`. No call site posts to the relay directly | same |

No `anl-*` finding. The trackingId rows are recorded as the approved exception, not as findings.

## Task 2: local gates

The gate table (on `62b1bfa87`, tree clean; `DENO_CERT=/root/.ccr/ca-bundle.crt` exported for lint and unit):

| Gate | Exit | Notes |
| ---- | ---- | ----- |
| `yarn build` | 0 | 14 tasks, 0 cached. The proxy refused telemetry hosts only (posthog, vercel), which has no effect on the build |
| `yarn lint:check` | 0 | 25/25 turbo tasks, and every repository guard reports 0 violations. The chain did not need splitting. Warnings only in files the phase does not touch: dev-seed generators 15, `IdentityProviderGate.svelte.test.ts` 1, `headerLogout.fixture.ts` 1 (the same set as 227-10) |
| `yarn format:check` | 0 | "All matched files use Prettier code style!" |
| `yarn workspace @openvaa/frontend check` | 0 | 4415 files, 0 errors, 0 warnings |
| every root `assert:*` (26 scripts) | 0 each | unit-coverage, i18n-catalog-namespaces, a11y-scan-wiring, video-webkit-wiring, voiceover-wiring, rpc-nullability, project-scoped-queries, comment-hygiene, no-candidate-app-names, e2e-coverage-tags, test-keys-scope, edge-env-defaults, declared-binaries, declared-imports, node-engine, env-pair-registry, env-names-current, migrations-frozen, adapter-casts, cookie-names, no-session-in-loads, grant-permission-enum, edge-function-env, auth-signup-closed, no-inline-iam-policies, hosted-settings-parity |
| `yarn test:unit` | 0 | 27/27 turbo tasks. Frontend 14548 passed / 33 skipped (545 files, 1 skipped), supabase 1897, dev-seed 1503 (stack up), app-shared 828, repo-gates 391 / 1 skipped, data 341, matching 72, llm 49, docs 48, core 33, argument-condensation 31, filters 25, question-info 22, plus `test:unit:tests` 603 and `test:unit:infra` 1050 |
| `git diff --stat 08d7ec66d..HEAD -- packages/supabase-types apps/supabase` | empty | |
| `git status --short` | empty | |

Against 227-10: frontend +164 tests (14384 → 14548, +3 files), app-shared +39 (789 → 828). Every other workspace count is equal.

Stack: Docker and Supabase were down at the start. `openvaa-stack-up` started them so that the dev-seed unit tests ran as in 227-10. Afterwards `yarn db:stop` (with backup, volumes kept) and the dockerd started by stack-up were stopped. No process of this plan is left running.

## E2E

No E2E run, delta 0. No code changed, so no project needs a targeted run.

## Deviations from Plan

1. **Phase base.** The plan's formula (`git log --diff-filter=A … 228-01-PLAN.md | tail -1`) yields `2bdf85661`. The orchestrator named `08d7ec66d`, the last pre-execution commit. Their trees under `apps packages tests infra` are identical (`git diff --exit-code` 0), so I used `08d7ec66d`, and every result holds for either.
2. STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, and no gsd-sdk helper was run, as the orchestrator instructed.

Otherwise the plan executed as written. There were no findings and so no `fix(228-11)` commit.

## Notes for plans 12 and 13

- The stack is **down** (stopped at the end of this plan). Run `openvaa-stack-up` before any E2E run.
- Last full-suite reference: the 227-close baselines, per the phase's E2E rule. This plan adds no spec and changes no served code, so its delta is 0.
- Browser-proof points from earlier summaries, collected:
  - `resultsPreview_shown` and `resultsPreview_open {trigger:'auto'}` fire at most once per document. A spec needing them twice must reload.
  - With `initiallyOpen` and the threshold met, one auto-open emits both events.
  - `relayCapture.getBatches()` exposes `batch.testCondition` / `batch.trackingId`, and a pageview-only batch never has them.
  - `voter-privacy-tracking-id` appears only after hydration. `voter-privacy-test-condition` is in the SSR HTML only when the page's own URL names the condition.
  - A spec opening a `?trackingId=` / `?testCondition=` link leaves `appContext-trackingId` / `appContext-testCondition` in sessionStorage. Visits without them write nothing, and `privacyAllowlists.ts` is unchanged.
- Any new axe scan in a throwaway must go through `assertAxeScan` / `themedAxeScans`. Run the full `yarn lint:check` after adding a spec, because the repository guards run only in its tail.
- Plan 13 still owns the ANLT-01 / criterion 1 (D-02) and ANLT-03 / criterion 3 (D-09) wording edits, and the browser check of T-228-15 (`voter-results-redraw`, `cold-entry-dataroot`).
- History for the stack cut: `9fb475f16` and the 228-03 RED/GREEN pairs are to be squashed into their features.

## Self-Check: PASSED

- The phase base `08d7ec66d` and HEAD `62b1bfa87` exist on `feat/voter-production-readiness`.
- The temporary base worktree was removed (`git worktree list` shows only the main checkout).
- `git status --short` was empty before this SUMMARY was written. No `dockerd` process remains (`pgrep -x dockerd` empty).
