---
workstream: test-speed-debt
gsd_state_version: 1.0
milestone: v2.22.1
milestone_name: Milestone Debt Follow-up
created: 2026-12-13
current_phase: 255
current_plan: 255-01
status: phase 255 planned, ready to execute
stopped_at: Planned phase 255 (10 plans)
last_updated: "2026-12-15T12:00:00.000Z"
last_activity: 2026-12-15
progress:
  total_phases: 2
  completed_phases: 1
  total_plans: 23
  completed_plans: 13
  percent: 57
---

# Project State

## Current Position

**Status:** v2.22.1 follow-up: phase 254 complete and verified (6/6); phase 255 planned (10 plans), ready to execute
**Current Phase:** 255
**Last Activity:** 2026-12-15
**Last Activity Description:** Phase 255 planned: 10 sequential plans (census and comments-only proof, rewrite ledger, six sweep batches over 361 gate-row comment references in 87 files plus 94 escape-row comment lines (6 more files, 93 in all), the reference rule as a report-only check (enforcing after the parallel restacks), the full run `255-final` and close). Before that, plan 254-13 complete: the archive's records fixed, D1/D2 filed with the operator's several-test-projects option, every gate green, the full run `254-final` 1034/1034 against 253-final with deltas 0, 11 todos closed (see below)

## Branch and Base

**Branch:** `feat/test-speed-and-debt`
**Base:** `akita-ship-wip` at `cf200e601`, rebased onto it 2026-12-14 on the operator's request (no merge commits; tree byte-identical to the pre-rebase tip, which is kept locally as `backup/test-speed-pre-rebase`)
**Restack note:** v2.20 (`feat/voter-production-readiness`) and v2.21 (`feat/admin-content-editing`) branch from `e74373e8` and will restack onto the akita tip; rebase this branch with `git rebase --onto <new-base> b300f161f` when akita moves, and record the new base here.

## Coordination

- Claimed elsewhere, not taken here: the 12 todos v2.20 and v2.21 claim, and the 7 the akita review claims or partly covers (see the prioritisation Sheet's "Worked on elsewhere" column).
- No migration is planned; any that becomes necessary re-checks its number against v2.20, v2.21 and akita.

## Base update (done 2026-12-13)

Merged `akita-ship-wip` at `42560169a` as `db7eefe31` (a merge, not a rebase, so the published branch was not rewritten; the tree equals the rebased one). Reference full run: `tests/e2e-runs/250-rebased-ref`, 1029/1029, 49.9 min.

### Before the merge

`akita-ship-wip` moved to `42560169a` (48 commits, the retro review's fixes, 767 files) while plan 250-04 was mid-verification. Phase 250 stays on `b300f161f` so its final full run is judged against `250-baseline` on the same base. Right after phase 250 closes, rebase onto the then-current `akita-ship-wip` and make a full run there; that run is the reference for phases 251-253. A trial merge shows one conflict, `tests/tests/fixtures/voter/voter-journey.fixture.ts`: akita's A11Y fix turned the election accordion's `option` roles into `button`, which plan 250-04's walk pin must follow.

## Progress

**Phases Complete:** 4/4 (archived to `.planning/milestones/v2.22-phases/`)
**Current Plan:** 255-01 (phase 254 verified; phase 255's 10 plans are written)
**Last full run on record:** `tests/e2e-runs/254-final`, 1034/1034 in 139 projects at `885457405`, test identities equal to `253-final`'s; the baseline phase 255's full run is judged against.
**akita-ship-wip:** at `04b6fd763` on 2026-12-15 (this branch's tip at phase 254's verification; an ancestor of HEAD, so nothing to integrate). Earlier `6896a4cbf`, also this branch's own commit. Both pushes were intended: the operator authorised fast-forwarding `akita-ship-wip` after each green phase (recorded 2026-12-15, phase 255 CONTEXT D-21).

## Roadmap Evolution

- 2026-12-14: v2.22.1 follow-up opened on the operator's request: phases 254 (code debt) and 255 (planning-reference sweep and close). Phase numbers 260-267 are taken by `feat/multi-tenant-foundations`; 254-259 are free.
- 2026-12-13: Workstream created by `/gsd-progress --do` (new workstream route) with phases 250 (test speed), 251 (CI speed and tooling), 252 (bug fixes), 253 (debt, test hardening, close).

## Session Continuity

**Stopped At:** Planned phase 255 (10 plans); next: execute 255-01
**Resume File:** None

- 2026-12-13: Phase 250 complete. Full E2E 53.5 → 50.9 min wall on the same base and posture (queue order, identity-provider split); frontend unit suite −12.6 %; admin session reuse measured and reverted.
- 2026-12-13: Phase 251 complete. CI: shared yarn-install everywhere, supabase-tests and supabase-types-drift folded into sql-lint, only .planning Markdown skips CI, dedupe and link-check gates, per-package test typechecks, `--no-restore` on the two CI runs followed by a stack stop. Full E2E `251-final` 1029/1029, 48.2 min (ref 49.9). Owed by CI: yarn cache hits on two runs, first green sql-lint, e2e-visual within 15 min. SC6 accepted by override (chain-d-n1 and pre-commit-eslint kept pending with reasons). Phase 252 adds the pgTAP test 79 cross-project link-audit count.
- 2026-12-14: Phase 252 complete. 10 bug todos closed (dev-seed external_id, SUPABASE_URL, multi-choice bounds; account-access unset-variable log and SMTP pre-check; pgTAP project scoping; selector sort order; Drawer isOpen; override warn; the cold /results server crash on an expired session; intro step list; confirm-page early press). 4 deferred for v2.20 overlap. Full E2E `252-final-2` 1033/1033, 49.0 min. Review: 7 of 9 fixed (confirm page now works when the bundle fails, +1 invitation-landing test); WR-02 (expired-session refresh, needs decision) and WR-05 (stale voter selectable flags) left as todos. The container restarted mid-phase; stale raw-table DROP rules for the old Docker bridge blocked storage/rest and were removed.
- 2026-12-14: Phase 253 complete. Test hardening (reach proof on the pathname, exact required badge, anon RLS guard scoped and error-checked, dev-seed portraits only for written candidates), tech debt (dataWriter nullability, closedReasonOf, listedElections, one catalogue reader), the Edge Functions tree lint-clean and in lint:check. The voter selectable-flags bug did not reproduce. Merged akita-ship-wip cf200e601 (stack slots, VoiceOver opt-in). `253-rebased-ref` and `253-final` both 1034/1034, identical; against 252-final-2 only invitation-landing +1. Both runs took about 61 min (49.6 before); the slowdown predates the merge and followed the container restart. 39 todos closed across the milestone.
- 2026-12-14: Milestone v2.22 completed and archived. Audit `passed` (21/21 success criteria; 27 tech-debt items, none blocking). Roadmap, audit and phase directories moved to `.planning/milestones/`; the `MILESTONES.md` entry and a `PROJECT.md` section added; this roadmap collapsed to its milestone line. Owed by CI: Phase 251's four CI-only proofs. No tag.
- 2026-12-14: Plan 254-01 complete. Slowdown verdict: host. A-B-A `--project` runs (contestant-journey, voter-journey, admin-access with its 872-test chain), head vs `6b3445e76`: B / A mean 1.044, 1.022, 0.937 on project busy time, all within 10 %, none noisy. The old tree itself runs 1.09-1.19x slower per test today than in `252-final-2` at the same load; both slow full runs and every run since fall in the boot that followed the container restart. Read the phase's full run against about 1.2 x 49.0 min; repeat the host snapshot first.
- 2026-12-14: Plan 254-02 complete. voter-journey category-intro red ruled not reproducible: five `--project voter-journey` runs on a cold dev server under eight busy loops (load1 mean 11.8-12.1 on 4 CPUs, psi_cpu_some about 84) all 5/5 green, 0 `[vite] server connection lost` in 15 page consoles, no reload. Consistent with the 2026-10-11 host-sleep diagnosis. Open items 1-4 split to `2026-12-14-voter-journey-reload-operator-questions.md` (needs_decision). No code change; deltas 0.

- 2026-12-14: Plan 254-03 complete. `lint-schema.mjs` resolves `DATABASE_URL` through `scripts/lib/databaseUrl.mjs`: unset names the local target on stderr, blank exits 1 naming the variable, the password never printed (cannot-connect message included). data's examples/tools and matching's examples type-checked; matching's example fixed (types, choice ids, unique question ids, matches paired by target) and runs. CI failure step prints `tests/e2e-runs/ci/idp-functions.log`, pinned by the workflow test. No E2E run (no served code); deltas 0.
- 2026-12-14: Plan 254-04 complete. 253 review IN-01..IN-04: closedReason keys typed through `ServedEntityType` (unread `ClosedReasonKey`/`ClosedReasonEntityType` dropped); `getEntityUserData` names `firstName`/`lastName`/`order` through `COLUMN_MAP`, pinned to `mapRow`'s output; the contestant reach predicates anchored to the pathname's start after an optional locale segment (`/api/contestant/...` outside); a non-empty both-filters `listedElections` case. `254-04-perm-closed-project` (chain = all 1034 tests) green, 1034/1034, per-project and title deltas 0.
- 2026-12-14: Plan 254-05 complete. The Turbo entry's 95-byte Paraglide index reproduced byte for byte: with jsDelivr unreachable and no `project.inlang/cache/`, Paraglide warns `PluginImportError`, compiles zero messages and exits 0, and the build is cached under a key that covers neither. `assertCompiledMessages` (red first) now fails `paraglide:compile` and `vite build` (build-only plugin, `buildStart` post + sequential after Paraglide's) on an index that exports no message; offline build and compile exit 1, the forced build is green. Dev server plugin list unchanged; `254-05-cold-entry-dataroot` 7/7, deltas 0. Vendoring the inlang plugins recorded as an option.
- 2026-12-14: Plan 254-06 complete. `SEED_ELECTION_DATE` ('2027-06-15', `seedElectionDate(SEED_REF_DATE)` at a 165-day offset) replaces all 28 `election_date` literals in 18 template files; generated date answers are an adult's date of birth (18-80 years before refDate). The default template's `con_01`..`con_05` are now `con_uudenmaa_north` .. `con_pirkanmaa`, same order; the default pipeline's rows are byte-identical under the id mapping. `seedDates` and `fixedIdNamespace` guards red first. Info page renders 06/15/2027; visual baselines render no election date. `254-06-perm-closed-project` 1034/1034 in 54.6 min, per-project and title deltas 0.
- 2026-12-14: Plan 254-07 complete. `e2e/base` declares `externalIdPrefix: P` (`P = 'test-e2e-base-'`); its 183 fixed rows' own ids are bare, refs and answer-map keys unchanged. Converted by a TypeScript-AST codemod recorded whole in the SUMMARY for the v2.20 restack (dry run on v2.20's base.ts: 183 ids, header found). `basePrefixEquivalence` pins the SHA-256 of the emitted rows recorded before the change (red first on the two structural cases). `setupFromTemplate` lost its e2e/base empty-prefix fallback. Closes 253's deferred literal-prefix item. `254-07-perm-closed-project` 1034/1034 in 55.8 min, per-project and title deltas 0.

- 2026-12-15: Plan 254-08 complete. `getLinkText` reads the registrable label through `tldts` `getDomainWithoutSuffix` (`allowPrivateDomains: true`; `user.github.io` → User) after stripping a trailing dot, and shows it in Unicode through `punycode/punycode.js`; an IP host now gives undefined. The eager import added 112.6 kB gzip to 25 of 204 route closures (voter results among them), over the 50 kB bar, so `getLinkText` moved to `linkText.ts`, imported dynamically by `InfoAnswer` in an `{#await}` (0 route closures; a link list renders after the import, not in SSR). `ARGUMENT_TYPES`/`REQUIRED_TYPES` spelled with `TYPE`. `tldts ^7.0.5`, `punycode ^2.3.1`, `@formatjs/icu-messageformat-parser 3.5.23` merge into their existing lock keys (7.4.15, 2.3.1, 3.5.23); dedupe clean. All red first. `254-08-perm-closed-project` 1034/1034 in 53.0 min, per-project and title deltas 0.

- 2026-12-15: Plan 254-09 complete. `svelte-eslint-parser` bumped: the frontend asks `^1.10.1` (the write-only `$bindable` fix, sveltejs/svelte-eslint-parser#986), and both ranges resolve to one lock entry, 1.13.0 (2026-11-28, admitted by the 7-day gate); dedupe clean, repeat install unchanged. The four `no-useless-assignment` disables (MultiConstituencySelector, OpinionQuestionInput, Video, EntityList) were reported as unused directives and removed; `TURBO_FORCE=true yarn lint:check` exit 0, findings equal to the baseline (17 warnings), rule still at error. The four components' client and server compile output equals the old output minus the comment, so no E2E run (D-16); deltas 0, expectation stays 1034 in 139 projects.
- 2026-12-15: Plan 254-10 complete. The contestant context keeps the task state's input in one private derived, `#taskStateInput`; `taskState` is `taskStateOf` over it and `taskStateWith(overrides)` (`TaskStateOverrides`: the two counts, the first unanswered opinion question, the name flag) answers it with a draft's members replaced. The profile page passes its shown required-info count and name flag, the question page the opinion count and first unanswered question without its own question, and reads the context's name flag (equal to the old inference: the profile is not edited there). Neither page imports `taskStateOf`; `taskState.ts` unchanged. Four context cases red first; page test cases unchanged (the shared fake's `taskStateWith` throws, each page test supplies it in `members`). A container restart killed the first run; a second was stopped for a Prettier wrap (`8c2a299ff`); the third was red (37 failed, 640 did not run) on a stale raw-table DROP rule for the old Docker bridge that blocked Mailpit (172.18.0.7), removed with `clean-raw.sh`. `254-10-perm-closed-project-4` 1034/1034 in 51.6 min, per-project and identity deltas 0.
- 2026-12-15: Plan 254-11 complete. WR-02 per D-02 option 1: `supabaseHandle` awaits `supabase.auth.getSession()` before `resolve` (a failed read logs at warn and the request continues signed out); in the installed auth-js the awaited read shares the client's own initial-session refresh, which resolves only after `TOKEN_REFRESHED` has run `setAll`. The write-after-response swallow stays as a backstop with a true comment. `supabaseHandle` exported; four unit cases with the real server client (constants mocked, global fetch stubbed), two red first. The cold-entry expired-session case (title kept) asserts the data response's `set-cookie` carries a new session cookie and the refreshed session is signed in: `254-11-cold-entry-red` failed only it, on the set-cookie assertion; green 7/7. Cost within noise (about 25 µs per request either way). `254-11-perm-closed-project` 1034/1034 in 52.3 min (Playwright 3103 s vs 3096 s for 254-10), per-project and identity deltas 0; no backstop warn left in the dev-server log.
- 2026-12-15: Plan 254-12 complete. Pre-commit ESLint re-measured under ESLint 10.15.0 (D-03): of 3008 files the hook's glob matches, 139 are red under the root `eslint` and in no repo-wide lint scope (`.planning` 95, `scripts` 30, `.claude` 8, `packages/supabase-types` 4 generated, `apps/supabase/scripts` 1, `infra` 1); inside the scopes the two agree file for file. Verdict disagree. `.lintstagedrc.json` now runs `scripts/lint-staged-eslint.mjs`: scopes read from the workspaces' `eslint <paths>` lint scripts (any other form throws) and the root `lint:check`'s eslint commands, `eslint --fix --no-warn-ignored` once per scope from its directory, other files untouched. Seven cases red first. Proven with `yarn lint-staged --no-stash`: a 24-error `.planning` `.mjs` passes byte-identical, a banned frontend import fails on the frontend rule. Todo resolved (`needs_decision: no`). The hook is not installed in this checkout (`core.hooksPath` unset; `prepare: husky` not run). No E2E (no served code); deltas 0, expectation 1034 in 139 projects.

- 2026-12-15: Plan 254-13 complete. `requirements-completed` on the 20 SUMMARYs of 250, 251 and 253 (251 SC-1 and SC-3 out while their CI proofs are owed); 250-VERIFICATION's closed gap moved to `gaps_closed` (`71568d138`), 6/6. D1/D2 in the 250 deferred items and `2026-12-14-parallel-perm-projects-d1-d2.md` with the operator's option of several test projects in parallel, re-checked after the multi-tenant milestone. `gh api`: 0 Actions runs for the branch, so the CI proofs stay owed. Twelve gates green; the hygiene report's residue is equal at `01b252c07` and HEAD (phase 255). Full run `254-final`: 1034/1034 in 139 projects, identities equal to `253-final`, summed deltas 0, Playwright 60.9 min (253-final 60.4, 252-final-2 49.0), per-project busy median 1.02 against 253-final. 11 todos moved to completed with `resolves_phase: 254`; pending: the voter-journey operator questions, D1/D2, the inlang-CDN option (filed from 254-05), voter-app-embeddable (D-06).
- 2026-12-15: Phase 254 verified (passed, 6/6). Phase 255 planned: 10 sequential plans. Census at `04b6fd763`: 725 gate-row occurrences, of which 363 in comments (361 to sweep in 87 files, 2 `UTF-16` allowlisted), 168 in strings and test titles, 194 in Markdown; 0 in migrations and schema. Rewrites are recorded as a replayable ledger for the v2.20, v2.21 and multi-tenant restacks (22 of the 87 files overlap them). `origin/akita-ship-wip` now points at `04b6fd763`, this branch's tip, by the operator's authorised fast-forward after each green phase. Orchestrator rulings (operator's low-attention defaults): SC1 measured by the comments-only check at zero with the raw residue classified; that check (`yarn report:planning-refs`) lands report-only and unchained, with a todo to make it enforcing after the v2.20, v2.21 and multi-tenant restacks. Second round (plan checker): the sweep set widened by escape rows (doc names, `OB-1`-style ids, `D-8`, threat ids; 94 lines in 31 files) with a named allowlist; hash-family comments open only at line start or after whitespace or `;`; citation line counts checked; base artefacts for the milestone tag, pgTAP totals, the test list and the full run's titles; reruns named `255-final-rN`; the akita fast-forward a separate checked step (CONTEXT D-23..D-34).

## Operator Next Steps

- Watch the first CI runs of this branch for Phase 251's owed proofs (Yarn cache saved then restored, a green consolidated sql-lint, e2e-visual inside 15 min with `--no-restore`, the dedupe and link-check steps green on a pull request).
- Execute phase 255 (`/gsd:execute-phase 255`), the planning-reference comment sweep (chain-d-n1); its full run `255-final` is judged against `254-final`.
- Decide the two `needs_decision` todos when convenient: the voter-journey reload operator questions and the inlang plugins without the CDN.
