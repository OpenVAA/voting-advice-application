---
phase: 227-small-ports-and-settings
plan: 10
subsystem: quality
tags: [quality, gates, hygiene, checklist, a11y, PORT-01, PORT-02, PORT-03, PORT-04, PORT-05, PORT-06]
requires: ["227-08", "227-09"]
provides:
  - "Comment hygiene, invariant greps and checklist dispositions for the phase diff (21890188d..HEAD)"
  - "Local gate results on the phase's last code commit"
affects: [227-11]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - tests/tests/specs/perm/perm-missing-nominations.spec.ts
decisions:
  - "The perm-missing-nominations picker scan goes through the shared assertAxeScan as a RawAxeRoute anchored on the unavailable election's note, as the a11y-scan wiring guard requires of every spec"
metrics:
  duration: ~110 min
  completed: 2026-12-21
  tasks: 2
  files: 1
---

# Phase 227 Plan 10: Quality pass and local gates Summary

The phase diff reads cleanly (comment hygiene, destructuring rule, results-navigation invariants, checklist). One gate was red: `yarn lint:check` failed on the a11y-scan wiring guard, because the rewritten `perm-missing-nominations` spec (227-08) built its own `AxeBuilder`. That was fixed at the source in `5ddb38bca`. After the fix, every local gate is green, and a targeted run of the changed project is green as well.

## Task 1: hygiene, invariants, checklist

**Comment hygiene.** Every comment added or changed in `git diff 21890188d..HEAD -- apps packages tests` was read. That covers TSDoc, inline `//`, the Svelte `@component` docblocks, the `<!-- -->` template notes, the dev-seed template headers, the spec header and the new `timeouts.ts` entry. None has historical narrative, a planning reference other than the bare `see phase 227`, or text addressed to the reviewer. A few readings were judged in place:
- The `CONTESTANT_HOME_SHOWN_TIMEOUT` doc carries a `reason:` with a measurement (9.5 s at three workers on a 4-CPU host). `timeouts.ts` asks for exactly this: "Raise either default only with a measured reason, recorded beside it". It is a reason for the value, not a story of the diagnosis.
- ElectionSelector's "an init-time short-circuit reads an empty `elections` array…" was already there at the base. Only "option" became "selectable option". It explains why the auto-select is an `$effect`.
- The results layouts' "Genuinely stable members … remain destructured" lines were also already there at the base. The phase only edited the getter lists in them.

`hygiene-grep-report.sh --save-baseline` was run at HEAD and at `21890188d` (temporary worktree, removed). The TSVs differ in one row only, `phase-ref 33 19 → 35 21`. The two new occurrences are both the sanctioned survivor form:
- `see phase 227` in `results/[[electionTab]]/+layout.svelte` (the single-election fallback comment)
- `(see phase 227)` in the `perm-missing-nominations.spec.ts` header

The `bare` count of `phase-ref` is 8 at HEAD, the same 8 tree-wide rows that predate the phase. `yarn assert:comment-hygiene` is green.

**Invariant greps** (phase diff, added lines):

| Check | Result |
| ----- | ------ |
| Destructured `nominationCounts` / `electionsWithNominations` / `appSettings` / `dataRoot` from `voterCtx`, `ctx`, `getVoterContext()`, `getAppContext()` | none. Pages read `appSettings` through the existing `$derived(voterCtx.appSettings)` / `$derived(ctx.appSettings)` aliases (value-replacing). The results layouts read `voterCtx.nominationCounts[…]` in place. `electionsWithNominations` has `$derived` read aliases, which is allowed for a value-replacing accessor, and each is commented so. `voterContext.type.ts` marks both new accessors as reactive and never to be destructured |
| `dataRoot` alias (`$derived(…dataRoot)`) | none. The constituency page reads `voterCtx.dataRoot.constituencies` inside its `$derived.by` |
| `view-transition-name` | none in source. The one added line is the entity-tab layout test's absence assertion, `expect(element.getAttribute('style') ?? '').not.toContain('view-transition-name')` (see Deviations, about the plan's verify grep) |
| `{@html` near the range labels | none added. The only `{@html` line in the diff is `QuestionBasicInfo`'s existing `{@html sanitizeHtml(info)}`, now followed by `{#if question}`. All three ranking views render the labels as text interpolation |
| `(located)/+layout.ts`, `results/[[electionTab]]/+layout.ts` | unchanged since the base. `layout.tracking.test.ts` passes 5/5, run alone and in the full suite |
| New catalogue keys | 8 keys in each of the seven locales (`constituencies.json` +4 lines, `elections.json` +8, `results.json` +4 per locale). `translationKey.ts` was regenerated in 227-02 (+8), and the completeness test is green in `yarn test:unit` |
| Axe unit cases per new UI state | ElectionSelector (unavailable note; few warning), QuestionBasicInfo (with arguments), RankingInput / RankingDisplay / RankingCompare (with labels: empty, partial, complete, locked), QuestionHeading (the setting matrix), constituency page (a warning line shown), results entity-tab layout (warning shown) |
| Migrations / `packages/supabase-types` | `git diff --exit-code 21890188d..HEAD -- apps/supabase/supabase/migrations packages/supabase-types` exits 0. `apps/supabase` is untouched |

**Checklist** (`.agents/code-review-checklist.md`, phase diff):

| Item | Disposition |
| ---- | ----------- |
| Solves the issue | met. PORT-01: metric setting through the voter context (227-01, 227-03). PORT-02: few-candidates warning in the results and on both pickers (227-01, 227-02, 227-06, 227-07). PORT-03: elections without nominations disabled, and the only one auto-selected (227-06, 227-07, 227-08). PORT-04: range labels (227-02, 227-05). PORT-05: pros and cons in the basic info (227-04). PORT-06: question number beside the tag (227-04). Browser proof of the warnings is plan 11's job |
| OWASP | met. `getNominationCounts` is one project-scoped select of four non-identifying columns, filtered `confirmed`, under the anon RLS. The stored settings are strict members, and an invalid value is caught to absent. Range labels are rendered as text, and a blank or non-string label is dropped. No new endpoint, storage or event. `localizeRangeLabels.ts` was added to the project-scoping guard (227-05) |
| Code style guide | met. Lint, format and svelte-check are clean (gates below) |
| No `any` | met. None in the non-test diff, and no `eslint-disable`, `@ts-ignore` or `@ts-expect-error` added |
| No repetition | met. The few-candidates rule is one pure module in app-shared (`isFewNominations`, `fewNominationTypes`, `fewNominationsWarningOn`), and the frontend calls it through `fewNominationTypesOf`. The offer and scope rules live in `#lib/routes/electionsOnOffer.ts`. The projections are pure functions in `nominationAndQuestionState.svelte.ts`. The warning reuses `Warning`, and the labels use the existing `small-label`. The single-election fallback `electionsWithNominations.length === 1 ? …[0].id : undefined` is repeated in the three results levels. This keeps the shape those three levels already had with `elections` at the base: each level resolves its own `activeElectionId` from the URL. The context's `currentResultsElectionOf` holds the same rule for non-route consumers |
| New entities documented | met. TSDoc on every export (settings types, `NominationCount`, `getNominationCounts`, `localizeRangeLabels`, `electionsOnOffer.ts`, `distanceMetric.ts`, `hasArguments`, voter-context accessors). The component docblocks of the six changed components are updated, and their generated pages were regenerated (227-09) |
| Repo docs updated | met (227-09). Publishers' settings page, developers' table (six rows), the matching page, four feature/guide pages, and the `context-reactivity` and `matching` skills |
| Tracking events | n/a by decision. No event added (analytics belong to Phase 228). The pickers, the results and the question page keep their existing events |
| Svelte component guidelines | met. New props are declared in the `.type.ts` files with TSDoc and listed in the docblocks. `concatClass` and rest props are kept on the roots. No new component |
| Errors handled and logged | met. Both picker loads catch a failed counts read, log it once with `log.error`, and degrade (every election stays on offer, no warning). The provider rejects on a query error. A malformed `rangeLabels` fails only itself. Invalid stored settings parse as absent |
| Failing checks | one, fixed: the a11y-scan wiring guard in `yarn lint:check` (`5ddb38bca`, see Deviations) |
| Shared dependents unaffected | met. `QuestionHeading` is shared with the Contestant App. With the setting off, the markup is unchanged apart from a test id on the number span, and the docs say it applies in both apps. ElectionSelector without the new props renders the same elements and attributes. `matchState` keeps its contract, with the algorithm now behind a getter. Manhattan stays the default. `git diff` of `apps/frontend/src/routes/contestant` is empty. E2E proof: 227-08's chain run (494/494) and this plan's targeted run |
| WCAG A/AA | met. Axe unit cases cover every new state (table above), and the E2E picker scan is now through `assertAxeScan`. The warnings are `Warning` (icon plus text, not colour alone). The disabled election's checkbox is `disabled` and described by its note via `aria-describedby`. The note sits outside the label, so the name stays the election's |
| Keyboard and screen reader | met for keyboard and names. The disabled option is skipped in the Tab order and announced with its note as description (`toHaveAccessibleDescription('No candidates yet')` in E2E). The constituency status region (`role="status"`) is rendered before any choice, so lines added after a pick are announced. The results warning is a plain sibling with no live region, as UI-SPEC decides. The range labels describe the ranking group (`aria-describedby`) before the count sentence. Listening with VoiceOver/NVDA is the VALIDATION manual-only row |
| No hard-coded locale | met. No `'en'` in the non-test source diff. `localizeRangeLabels` takes the default locale as a parameter from the provider. The one `'en'` in the diff is the E2E spec's explicit `localePath('en')` / `buildRoute({ …, locale: 'en' })` for a deep link whose English text it asserts, the established test pattern (`adminContestants.fixture.ts`, `adminLoginPage.fixture.ts`), not a default or fallback |
| Tests assert behaviour | met. Counts are derived from fixtures, not repo-wide totals. Markup identity is element-and-attribute (Svelte's `<!---->` anchors normalised). No version pins, and no assertions on comment wording |
| Docs where necessary | met (227-09) |
| Comment hygiene | met (above) |
| Clean history / no self-fixes | open for the stack cut. In-phase fix-ups exist: `d4a70505d` (227-04 comment wording), `33b17c358` (227-05 guard entry for a 227-02 file), `fc6925984` (227-08 timeout) and `5ddb38bca` (this plan's spec fix of 227-08's rewrite). They are separate on this working branch and are to be squashed into their features when the branch is cut into review PRs |
| Formatting-only commits | n/a. None |
| `[db]` tag | n/a. No migration, `apps/supabase` untouched |
| E2E: fixture size, single-spec steps | met. `contestantEntityPages.fixture.ts` changed by one line (the budget). The spec's own helpers (`idOf`, `electionIdsInUrl`, the scan route) live in the spec |
| Supabase backend / adapter / Edge Functions sections | adapter: met. `getNominationCounts` is on the existing provider class (mixin, `init({ fetch })`), and the row mapping reads the four columns it selects. Backend and Edge Functions: n/a, untouched |

## Task 2: local gates

The gate table (on `5ddb38bca`, the phase's last code commit, tree clean):

| Gate | Result |
| ---- | ------ |
| `yarn build` | exit 0 (14 tasks, 7 cached) |
| `yarn lint:check` (`DENO_CERT=/root/.ccr/ca-bundle.crt` exported), first run on `1e119c933` | **exit 1**. 25/25 turbo tasks passed, including `@openvaa/supabase:lint` and `:typecheck` (cache miss, ran with the cert). The a11y-scan wiring guard then failed: `perm-missing-nominations.spec.ts constructs its own AxeBuilder, calls .withTags( or imports the axe package` |
| `yarn lint:check` after `5ddb38bca` | exit 0. 25/25 tasks, and every guard reports 0 violations. The warnings it prints (dev-seed generators 15, `IdentityProviderGate.svelte.test.ts` 1, `headerLogout.fixture.ts` 1) are all in files this phase does not touch. The chain did not need splitting |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/frontend check` | exit 0: 4407 files, 0 errors, 0 warnings |
| every root `assert:*` (26 scripts) | none printed `RED` |
| `yarn test:unit` (`DENO_CERT` set) | exit 0: 27/27 turbo tasks. Frontend 14384 passed / 33 skipped (542 files, 1 skipped), supabase 1897, dev-seed 1503 (stack up), app-shared 789, repo-gates 391 / 1 skipped, data 341, plus `test:unit:tests` 603 and `test:unit:infra` 1050 |
| `git diff --exit-code 21890188d..HEAD -- packages/supabase-types` | exit 0 |
| `git status --short apps packages tests` | empty |

## E2E

The plan said "no E2E run, delta 0", but fix `5ddb38bca` changes a spec, so one targeted run was made (Deviation 2). Without that fix the record would be "no E2E run, delta 0".

| Run dir | Tree | Exit | Void | Passed | Failed | Did not run | perm-missing-nominations | Verdict |
|---------|------|------|------|--------|--------|-------------|--------------------------|---------|
| `227-10-pmn` | `5ddb38bca` (`head` file) | 0 | no | 492 | 0 | 0 | 2 of 2 | **Green.** `e2e_check.py green tests/e2e-runs/227-10-pmn tests/e2e-runs/226-throwaway,tests/e2e-runs/227-pmn-3 '{"perm-missing-nominations": 2}'` exits 0 |

The run is `--project perm-missing-nominations` (the chain anchor and its entries) and took 27.5 min. Every project's passed count equals its baseline count. `perm-missing-nominations` is 2, the canonical count after 227-08 parked its throwaway, so this plan's delta is 0 and both 227-08 titles are unchanged. The phase's net delta against `226-throwaway` stays +1, in `perm-missing-nominations`.

## Deviations from Plan

1. **[Rule 1 - Bug, spec] The picker's axe scan bypassed the shared scan core (`5ddb38bca`).** The 227-08 rewrite of `perm-missing-nominations.spec.ts` built its own `new AxeBuilder({ page }).withTags(WCAG_TAGS)` and called `assertAxeGates` directly. `scripts/assert-a11y-scan-wiring.mjs` (check 4a, run by `yarn lint:check`) forbids this, so that no spec can relax the tag set on its own. 227-08 ran only scoped lint, so the guard first ran here. The scan is now `assertAxeScan(page, ELECTIONS_SCAN, …)`, with a `RawAxeRoute` for `Elections` anchored on `testIds.voter.elections.optionUnavailable`, which follows `perm-front-page`'s precedent. Nothing is relaxed: the shared path waits for the data-driven anchor, settles the animations, and adds the suite-wide raw i18n key gate on top of the same axe gates.
2. **E2E run although the plan says "no E2E run, delta 0".** Fix 1 changes a spec. Under CLAUDE.md's operator ruling, a plan that changes a spec makes one targeted green run of that project after its last code commit, and CLAUDE.md takes precedence over the plan. Hence the run above.
3. **The plan's Task 1 verify command is red by construction.** Its grep `view-transition-name` over added lines matches the entity-tab layout test's absence assertion (227-07), which guards the very invariant the grep checks. The test was left as it is. The same grep without that one line finds nothing, and the other two parts of the verify (the destructure grep and the unchanged-files check) pass.
4. STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, as the orchestrator instructed, although the plan's verification asked for it.

## Notes for plan 11

- The `perm-missing-nominations` count stays 2 after the fix. Its first test now runs `assertAxeScan`, which also attaches `raw-i18n-keys-perm-missing-nominations-elections.json` and `axe-violations-perm-missing-nominations-elections.json`.
- Any new axe scan in the throwaway spec must go through `assertAxeScan` (or `themedAxeScans`), never its own `AxeBuilder`. The wiring guard would turn `lint:check` red, and the guard runs over every tracked file under `tests/tests/`, a parked throwaway copied in included.
- Run the full `yarn lint:check` (not only scoped ESLint) after adding a spec. The repository guards run only in its tail.
- The results warning and the constituency-picker warning still have no browser proof. They are the `227-small-ports` throwaway's job, per research.

## Self-Check: PASSED

- Commit `5ddb38bca` exists on `feat/voter-production-readiness`. The phase base is `21890188d`.
- `tests/tests/specs/perm/perm-missing-nominations.spec.ts` no longer imports `@axe-core/playwright`, and `node scripts/assert-a11y-scan-wiring.mjs` reports 0 violations.
- `tests/e2e-runs/227-10-pmn/exit` is `0`, it has no `VOID-host-suspend.txt`, and `head` is `5ddb38bca…`.
- The temporary base worktree was removed (`git worktree list` shows only the main checkout). `git status --short apps packages tests` is empty.
