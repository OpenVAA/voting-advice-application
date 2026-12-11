# Roadmap: OpenVAA

This file is the roadmap of the `contestant-production` workstream (branch `planning/v2.18-contestant-production`). It holds one milestone. The roadmap at the top of `.planning/` holds milestone v2.16 and the `deployment` workstream holds v2.17; this file repeats neither. Phase numbers are shared across the workstreams and the downstream repository: 181 to 190 are v2.17's and 191 to 195 the `nuorten-2027` workstream's (in `deploy-nuortenvaalikone`), so this milestone starts at 196.

## v2.18 Contestant App — Production Readiness for Nuorten vaalikone 2027

**Phases 196 to 210, planned, in five parallel waves (A to E).**

**Milestone goal:** The Contestant App is ready for the Nuorten vaalikone 2027 deployment: candidates of the 2027 parliamentary election register themselves with bank ID, define their own nomination (one constituency, a parent party from the imported parties), and fill in their profile and answers in fi, sv or en. The milestone has 39 requirements (OPS 4, FIX 7, NOM 4, PERF 4, LOAD 2, I18N 5, A11Y 6, UX 4, ADMIN 3) in 15 phases.

**Sources.** `REQUIREMENTS.md` in this directory is the source of truth; each requirement names the pending todo(s) it discharges in `.planning/todos/pending/`. The deployment shape is the operator's of 2026-11-28: candidates only, bank-ID self-registration never combined with a candidate bulk import, candidates edit their own nominations, elections/constituencies/parties/questions by bulk import, locales fi, sv, en with Finnish the default. The Idura integration is outside this milestone.

**Operator rulings that shape this roadmap (2026-11-28).**

- OPS-01/OPS-02 first; PERF-05 early; LOAD-05/06 after PERF-02..04 and before the runbook; ADMIN-04..06 late; OPS-04 last.
- Maximise parallelism: each phase's **Depends on** line lists only true dependencies (a capability or a file area the phase needs settled), and the phases are grouped into waves under § Parallel waves. Phases that edit the same area are kept out of the same wave where the overlap is visible.
- Batch operator interventions: every step that needs the operator sits at the end of its phase, or in a phase built for it, is marked **needs the operator**, and is listed by wave under § Operator touchpoints. Terraform and AWS work is an operator-attended session on a local machine with an AWS session the operator provides.

**Standing rules, inherited by every phase below.**

- The cardinal E2E rule holds: no failing E2E test, a test that did not run counts as failed, and there is no known-flaky exemption. Within a phase, plans make targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run after the plan's last code commit); the phase's final plan, or its verification, makes one complete full-suite run judged against the last full run with the summed test-count deltas (CLAUDE.md, operator ruling of 2026-11-09).
- **The closing full run of every phase other than 196 and 197 waits for PERF-05 (Phase 197).** Their work runs in parallel with 197; only their close is gated. This is a gate on closing, not a work dependency, so it is not repeated on each **Depends on** line. Satisfied 2026-11-29: Phase 197 closed on evidence (operator decision).
- Every user-facing string this milestone adds ships in all seven locales (`da, en, et, fi, fr, lb, sv`); only fi, sv and en are native-reviewed here (I18N-10), the others are Future Requirements.
- Every new or changed surface passes the WCAG 2.1 AA axe gate of the authenticated scan family.
- A guard, test or check this milestone adds counts once it has been seen failing (a negative control).
- A schema change is an appended, numbered migration (the baseline was frozen by v2.17 Phase 181), with `yarn db:types` and `yarn db:lint:sql` after it and pgTAP tests for each new refusal. Two phases of one wave that both append a migration take their numbers at merge, in wave order.
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file.
- A phase that touches staging or a hosted project (207, 210) does so only after Phase 196 has recorded OPS-01, so it runs on publishable and secret keys.

**Contact with other workstreams.**

- OPS-01 is executed in the `deployment` workstream (Phase 189.1.2 in `.planning/workstreams/deployment/ROADMAP.md`), including its own operator sittings; Phase 196 only verifies and records it.
- OPS-02 reads the root record of v2.16 (`.planning/ROADMAP.md`); ticking Phases 178 and 179 there belongs to the v2.16 record, and Phase 196 verifies that it has happened.
- PERF-04 may add a CDN origin or cache rules under `infra/modules/`; that Terraform is upstream code and reaches the `nuorten-2027` instance by its sync, never by a downstream edit.
- OPS-04's runbook names the production project of the downstream instance; the instance's own files stay in `deploy-nuortenvaalikone`.

**UI hint.** Phases 199, 200, 201, 202, 205, 206, 208 and 209 carry it.

## Phases

- [x] **Phase 196: Prerequisites Verified** - The keys move of v2.17 Phase 189.1.2 and v2.16 Phases 178 and 179 are verified complete and recorded (OPS-01, OPS-02) (completed 2026-11-30)
- [x] **Phase 197: Slow First Route Load Fixed** - The intermittent slow first route load that turns full E2E runs red has a named root cause and a fix shown by a negative control (PERF-05) (completed 2026-11-29, closed on evidence by operator decision: 7/7 plans, 05 and 06 skipped)
- [x] **Phase 198: Account Lookups and Session Round Trip** - Sign-in and link-request account lookups use an index, and a protected page load makes one `getUser()` call (PERF-02, PERF-03) (completed 2026-11-29)
- [x] **Phase 199: Correctness Fixes** - Stale entity after an admin change, the ordered-choice crash, 320 px overflow, drawer Escape, link lists and missing translation params are fixed (FIX-05, FIX-06, FIX-07, FIX-08, FIX-09, FIX-10) (completed 2026-11-29)
- [x] **Phase 200: Accessible Component Patterns and Scan Coverage** - Tabs and Expander follow their APG patterns, control edges meet 3:1, and the unscanned modal and empty states are scanned (A11Y-09, A11Y-10, A11Y-11, A11Y-12) (completed 2026-11-29)
- [x] **Phase 201: Nomination Editor Integrity** - A candidate's nomination save never destroys an administrator's concurrent change, the write path is bounded in the database, and the untested editor states are reached (NOM-09, NOM-10, NOM-11, NOM-12)
- [x] **Phase 202: Finnish Default Locale from One Source** - A Finnish-default instance serves Finnish unprefixed and sv/en under prefixes, with `projects.default_locale` the one source of the default (I18N-08, I18N-09)
- [x] **Phase 203: Candidate Mail in the Candidate's Language and the Instance's Brand** - A candidate's preferred locale is stored and used by every mail sent to them, and account-access mails carry the project's app name and overrides (FIX-04, I18N-12)
- [x] **Phase 204: Client Error Reporting** - Client-side runtime errors of the Contestant and Voter Apps reach the server log with build id and route and no personal data (OPS-03)
- [x] **Phase 205: Candidate Editing Experience** - Info questions by category, textarea autosave, one-view opinion answering and reorderable ordered choices (UX-01, UX-02, UX-03, UX-04)
- [x] **Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility** - The entry flow fits 320 px in fi, sv and en; fi and sv strings are native-reviewed; the flow is walked by keyboard and screen reader and browser-suggested passwords are checked; every finding is fixed (I18N-10, I18N-11, A11Y-08, A11Y-13) (completed 2026-12-08)
- [x] **Phase 207: Portrait Caching and Election-Scale Load** - Portraits are cached, and candidate sign-in, profile save and answer save are measured at election scale on staging with the launch-day peak shown served (PERF-04, LOAD-05, LOAD-06) (completed 2026-12-10)
- [x] **Phase 208: Admin Candidate Management** - An administrator lists, searches and opens contestants (candidates and parties) in the Admin App and fixes their account and entity data (ADMIN-04) (completed 2026-12-03)
- [x] **Phase 208.1: Admin Act-As in the Contestant App** (INSERTED) - An administrator uses the Contestant App's editing screens for a chosen contestant under their own admin grant (ADMIN-07)
- [x] **Phase 209: Admin Nomination Review and Party Confirmation** - An administrator confirms or rejects requested parent parties and views and corrects a candidate's nominations; contestants' name-change requests join the same queue (ADMIN-05, ADMIN-06, ADMIN-08) (completed 2026-12-05)
- [x] **Phase 210: Launch Runbook** - An operator runbook covers opening, locking, re-opening, incidents and the pre-launch checks on the production project (OPS-04) (completed 2026-12-11)

## Parallel waves

A wave's phases have no dependency on each other and can run at the same time. A phase can start as soon as the phases on its **Depends on** line are complete, so a phase may start before its whole previous wave has closed; the waves are the earliest schedule when every phase takes the same time. Every phase of waves A to E closes only after Phase 197 is green (standing rule; satisfied 2026-11-29, Phase 197 closed on evidence).

| Wave | Phases | Why they can run together | Overlap watched |
|------|--------|---------------------------|-----------------|
| A | 196, 197, 198, 199, 200 | No phase depends on another: 196 is records only, 197 the E2E harness and dev server, 198 the database lookups and the server auth hook, 199 contestant and voter bug fixes, 200 the shared Tabs/Expander components, theme contrast and the scan family. | 198 (server side of the protected-route `getUser()`) and 199's FIX-05 (the client's entity refresh on navigation) both reach the protected Contestant layout; their plans name the files each owns. 199 FIX-10 and 202 both touch `lib/i18n`, so 202 waits for 199. |
| B | 201, 202, 203, 204, 205 | 201 the nomination editor and its RPCs; 202 Paraglide's base locale, `lib/i18n/init.ts` and the adapters' default; 203 the user's metadata, `send-email`, `account-access` and the mail helpers; 204 `hooks.client.ts` and a logging endpoint; 205 the profile and question views and the ordered-select input. | 201 and 205 are both in the Contestant App but on different routes (nominations against profile/questions). 203 waits for 198 (both edit `account-access`); 204 waits for 198 (both edit `hooks.server.ts`); 205 waits for 199 (the ordered-choice `Input`) and 200 (Expander, Tabs). |
| C | 206, 207, 208, 208.1 | The operator wave: 206 the candidate flow's text, layout and accessibility fixes; 207 infrastructure, storage caching and the load test on staging; 208 new Admin App routes; 208.1 act-as in the Contestant App, after 208. | 208 is the first of the late admin phases; it reads 199's FIX-05 refresh, not its files. 208.1 follows 208 and touches the contestant context and layouts, which 206's fixes may also touch. |
| D | 209 | Needs 208's candidate screens, 208.1's act-as and 201's concurrency guarantee. | — |
| E | 210 | Needs the load limits of 207, the admin tools of 209 and the error log of 204. | — |

Operator touchpoints are concentrated in wave C (all review, walk, browser and staging sessions) and wave E (production checks and launch approval), so they can be scheduled as two blocks; see § Operator touchpoints.

## Phase Details

### Phase 196: Prerequisites Verified
**Goal**: No work outside this workstream that the milestone depends on is open: the deployment runs on publishable and secret keys, and the v2.16 record matches its executed tree.
**Wave**: A
**Depends on**: Nothing in this milestone. Waits on v2.17 Phase 189.1.2 being executed in the `deployment` workstream (whose own operator sittings are scheduled there, not here).
**Requirements**: OPS-01, OPS-02
**Success Criteria** (what must be TRUE):
  1. Phase 189.1.2 is ticked complete in `.planning/workstreams/deployment/ROADMAP.md` with a passed verification, and its record shows staging observed (dated) serving on the publishable key with the legacy keys disabled (OPS-01).
  2. Phases 178 and 179 are ticked in `.planning/ROADMAP.md`, each with a passed verification on record, and the tree contains their delivered code (OPS-02).
  3. The workstream's STATE.md records both facts with their dates and sources, and no requirement of this milestone cites a v2.16 or v2.17 item that is still open.
**Operator**: none in this phase. If the root record is not yet ticked, the phase reports it to the v2.16 session rather than editing the root files.
**Plans**: 1 plan

Plans:
- [x] 196-01-PLAN.md — Read-only prerequisite checker (189.1.2 keys move; 178/179 closure), then a BLOCKED record naming owners or the dated close record

### Phase 197: Slow First Route Load Fixed
**Goal**: Full E2E runs are green repeatably, because the intermittent slow first route load has a named root cause and a fix.
**Wave**: A
**Depends on**: Nothing
**Requirements**: PERF-05
**Success Criteria** (what must be TRUE):
  1. The root cause of the slow first route load is named and backed by evidence sampled during a failing run (host load, dev-server module timings or request traces), not inferred.
  2. A negative control reproduces the failure on the unfixed tree (or with the fix reverted) and the same control is green with the fix.
  3. Consecutive complete full-suite runs, as many as the phase's plan sets in advance, are green with no void marker and no "did not run" test.
  4. No timeout was raised and no retry was added as the fix; the todo `2026-11-01-e2e-intermittent-slow-first-route-load.md` is closed on that record.
**Operator**: none.
**Plans**: 7 plans, complete 2026-11-29 (7/7; 05 and 06 skipped)
**Closed on evidence** (operator decision 2026-11-29): criterion 1 closed as not reproducible at 3 workers (class 4, cold transforms during concurrent first loads, the leading candidate); criterion 2 waived, no fix made; criteria 3 and 4 met by `197-07-full-1..3` at `8d843c8e7`, 750/750 each.

Plans:
- [x] 197-01-PLAN.md — Wrapper instrumentation: in-run host sampler (host-state.log with PSI), `--vite-debug`, `--grep`, `--workers`, self-test cases
- [x] 197-02-PLAN.md — Post-run analysis `e2e-timing.mjs` (ratio by phase, first-request latency, crawl end, reloads, failure-window samples) and the `cold-reopen` annotation in `signInFromCold` (wave 2, after 197-01)
- [x] 197-03-PLAN.md — Cold-start burst control as a `@probe` spec run alone through the wrapper (wave 2, after 197-01)
- [x] 197-04-PLAN.md — Evidence batch on an idle box (overhead pair, baseline full run, burst K=3, then K=5, then the --workers 6 stressor) and the named cause in 197-DIAGNOSIS.md
- [x] 197-05-PLAN.md — (skipped, operator decision 2026-11-29: close 197 on evidence) Operator decision on cause and fix route, the fix as separate commit(s), targeted green runs
- [x] 197-06-PLAN.md — (skipped, operator decision 2026-11-29: close 197 on evidence) Negative control alternated A,B,A,B (fix reverted / applied) on a pinned HEAD
- [x] 197-07-PLAN.md — N = 3 consecutive green full runs, criterion-4 record, todo closed

### Phase 198: Account Lookups and Session Round Trip
**Goal**: The sign-in path does not slow down as candidates register: account lookups are indexed and a protected page load makes one auth round trip.
**Wave**: A
**Depends on**: Nothing
**Requirements**: PERF-02, PERF-03
**Success Criteria** (what must be TRUE):
  1. `EXPLAIN` of the account lookups an identity-provider sign-in (`identity_match_value`) and an account-access link request make shows an index scan on a local database seeded with several thousand users, where it showed a sequential scan of `auth.users`; a check fails when the index is dropped (PERF-02).
  2. A protected Contestant App page load makes exactly one `getUser()` round trip, shown by a test that counts the calls and fails on two (PERF-03).
  3. The new indexes arrive as an appended migration that `yarn db:lint:sql` passes.
**Operator**: none (measured locally; the hosted effect is re-measured in Phase 207).
**Plans**: 3 plans, complete 2026-11-29 (3/3)

Plans:
- [x] 198-01-PLAN.md — PERF-02: red-first pgTAP index-use proof over 5000 users; indexable email predicates, `private.identity_match_values` + trigger on `auth.users`, one appended migration; local apply, types, lint (wave 1)
- [x] 198-02-PLAN.md — PERF-03: red-at-2 request-level `getUser()` count test; server writer verifies through `locals.safeGetSession`; forged-token and mutant controls (wave 1)
- [x] 198-03-PLAN.md — Targeted E2E runs per affected project, then the phase-close full run once Phase 197 is green; todos closed (wave 2)

Note for Phases 203 and 204: Phase 198's plans edit neither `account-access` nor `hooks.server.ts`.

### Phase 199: Correctness Fixes
**Goal**: The bugs candidates and voters would hit in the 2027 deployment are gone, each pinned by a test that fails without its fix.
**Wave**: A
**Depends on**: Nothing
**Requirements**: FIX-05, FIX-06, FIX-07, FIX-08, FIX-09, FIX-10
**Success Criteria** (what must be TRUE):
  1. After an administrator changes a candidate's entity or nomination, the candidate's home, menu and task state show the change on their next navigation without signing out (FIX-05).
  2. A candidate opens and saves an ordered multiple-choice question with no answer and no unhandled error is raised (FIX-06).
  3. A profile with a multiple-text info question at 320 px has no horizontal scroll, and the navigation drawer closes on Escape and returns focus to its opener (FIX-07, FIX-08).
  4. A voter sees each link of a candidate's link-list answer as its own link (FIX-09).
  5. No user-facing string renders "undefined" or a raw `{placeholder}` when a translation parameter is missing, shown by a test over a message with an omitted parameter (FIX-10).
**Operator**: none.
**Plans**: 7 plans (wave 1: 01, 02, 03, 05, 06; wave 2: 04; wave 3: 07), complete 2026-11-29 (7/7)

Plans:
- [x] 199-01-PLAN.md — FIX-05: entity-load dependency key, `afterNavigate` refresh on every navigation inside one entity (question → question included) with apply-if-changed guard and keep-last-good, four `follow:` E2E tests
- [x] 199-02-PLAN.md — FIX-06: guard the `select-multiple` effect in `Input.svelte` against a prop reset; spread-harness component test and journey `pageerror` assertion
- [x] 199-03-PLAN.md — FIX-07: multi-text rows on two lines in narrow containers, hidden language label `sr-only`; profile phone tests at 320/390
- [x] 199-04-PLAN.md — FIX-08: Escape closes the navigation drawer and returns focus (window handler, `hasOpenDialog` guard); journey assertions
- [x] 199-05-PLAN.md — FIX-09: link-list items formatted one by one, sanitising path kept; component tests incl. hostile items
- [x] 199-06-PLAN.md — FIX-10: missing translation params filled with `''` on the Paraglide and override paths, override errors fall back; catalogue guard
- [x] 199-07-PLAN.md — Phase close: full-suite E2E run after Phase 197 is green, reconciled with the summed deltas; FIX-06 log scan

**UI hint**: yes

### Phase 200: Accessible Component Patterns and Scan Coverage
**Goal**: The shared components candidates use follow their WAI-ARIA patterns and contrast rules, and every candidate state is in the axe scan, so the manual walk in Phase 206 starts from conforming parts.
**Wave**: A
**Depends on**: Nothing
**Requirements**: A11Y-09, A11Y-10, A11Y-11, A11Y-12
**Success Criteria** (what must be TRUE):
  1. Form-control edges on the shaded page measure at least 3:1 against it, in light and dark themes, by a computed-contrast test (A11Y-09).
  2. The logout modal's unsaved-changes state, reached over a dirty profile, a dirty question and the dirty nomination-details editor (the three routes that raise the navigation guard), and the empty-answer candidate states are in the axe scan and pass; the native `window.confirm` of PreventNavigation is a stated limit no axe scan can reach, covered by the behaviour tests (A11Y-10) (amended 2026-11-28 by operator ruling: the prevent-navigation prompt is a native confirm).
  3. The Tabs component has the tablist/tab/tabpanel roles, a roving tabindex, and arrow, Home and End keys, shown by a keyboard test (A11Y-11).
  4. The Expander is a disclosure: a button with `aria-expanded` controlling its region, operable by Enter and Space, shown by a keyboard test (A11Y-12).
**Operator**: none (the manual checks are in Phase 206).
**Plans**: 4 plans in 2 waves (200-03 executes after Phase 199's plans that edit `input/`), complete 2026-11-29 (4/4)

Plans:
- [x] 200-01-PLAN.md — Tabs to the APG tabs pattern, tabpanels in both consumers, focus reset leaves a focused tab alone, keyboard tests (A11Y-11)
- [x] 200-02-PLAN.md — Expander to the disclosure pattern with title snippet and edgeToEdge, test sites moved to the button, Enter/Space test (A11Y-12)
- [x] 200-03-PLAN.md — Secondary-derived 1px control edge and computed-contrast tests on the shaded entry screens (A11Y-09)
- [x] 200-04-PLAN.md — Unsaved-changes logout modal and questions empty state scanned, profile edge measured, docs and todos, phase full run (A11Y-10, A11Y-09)
**UI hint**: yes

### Phase 201: Nomination Editor Integrity
**Goal**: A candidate defining their own nomination can never destroy an administrator's concurrent change, and the database itself refuses an out-of-bounds or out-of-project nomination.
**Wave**: B
**Depends on**: Phase 199 (FIX-05 rewires the task state and entity refresh this phase's editor and NOM-12 build on)
**Requirements**: NOM-09, NOM-10, NOM-11, NOM-12
**Success Criteria** (what must be TRUE):
  1. When an administrator adds or changes a nomination while a candidate's editor is open, the candidate's save neither deletes nor overwrites it; the candidate is told and shown the current state, shown by an E2E test that makes the concurrent change (NOM-09).
  2. The nomination write path refuses oversized arguments and a parent or constituency outside the project's elections, each refusal covered by a pgTAP test seen failing first (NOM-10).
  3. Every nomination-editor and nominations-view state that only component tests held is reached by a browser test or an axe scan (NOM-11).
  4. `nominationsEditable` is a required input of the task state; omitting it is a type error at every caller (NOM-12).
**Operator**: none. The UI-contract reads the todo leaves "to a person" are turned into browser assertions here; any that cannot be is carried to the walk in Phase 206.
**Plans**: 7 plans in 6 waves (wave 1: 01, 02; then 03, 04, 05, 06, 07 in sequence), revised after the plan check. Migration: highest on the branch + 1 at execution time (00008 on today's tree), renumbered in wave order 201, 202, 203 at merge; pgTAP file 61. About 10-11 near-full E2E runs under the shared lock.

Plans:
- [x] 201-01-PLAN.md — NOM-09/NOM-10 database: compare-and-set statements in `set_entity_nominations` (planted-interleaving pgTAP, red first; lock-shortfall cell W3 required), `p_expected_versions` bound, election/constituency/parent refused with 22023 before any write; the migration, types, lint (wave 1)
- [x] 201-02-PLAN.md — NOM-12: `nominationEntryOffered` required in `TaskStateInput`, a context accessor passed by the profile and question pages, `@ts-expect-error` guard seen red; one targeted run, or 201-01's (wave 1)
- [x] 201-03-PLAN.md — NOM-09 client and browser proof: an appeared nomination never removed or moved in the rebuild after `changed` (`appearedIdsOf`, `buildCards`' `appeared` ids), three `concurrent:` E2E tests (add in an unchosen election, add at another constituency of a chosen election, change) (wave 2, after 01)
- [x] 201-04-PLAN.md — NOM-11 behaviour: `states:` browser reaches of `failed`, `tooManyPending`, the options error, the kept section, the removal lines, start-from-constituency, the forwarded refusal (held before the re-read); green run deferred to 05's (wave 3)
- [x] 201-05-PLAN.md — NOM-11 scans: the unscanned editor states (incl. held saving/loading) in both themes, each red on its named part, a held save aborted; phone-width measurements; the covering green run (wave 4)
- [x] 201-06-PLAN.md — NOM-11 reads: 320 px in da/et/fi/fr/lb/sv, accessible-name/live-region/list-role assertions, the voter election page; the rest carried by row to Phase 206 (wave 5)
- [x] 201-07-PLAN.md — Phase close: applied-migration check, full-suite run reconciled with the summed deltas, static gates, five todos closed, every left-open item filed (wave 6)
**UI hint**: yes

### Phase 202: Finnish Default Locale from One Source
**Goal**: A Finnish-default instance serves Finnish at its unprefixed URLs, and every place that needs the project's default locale reads it from one source.
**Wave**: B
**Depends on**: Phase 199 (FIX-10 changes the translation wrapper in `lib/i18n` that this phase's default-locale work also edits)
**Requirements**: I18N-08, I18N-09
**Success Criteria** (what must be TRUE):
  1. On an instance whose default locale is fi, `/` and every unprefixed route serve Finnish, and `/sv/…` and `/en/…` serve Swedish and English; a request for `/fi/…` lands on the unprefixed URL (I18N-08).
  2. The upstream default instance (en default) keeps serving English unprefixed, so the change is configuration, not a fork.
  3. `projects.default_locale` is the one source of the default: the i18n default, the adapters' fallback and the name rule all follow it, shown by a test that changes the column and sees each follow (I18N-09).
**Operator**: none.
**Plans**: 6 plans in 5 waves (wave 1: 01, 02; wave 2: 03; wave 3: 04; wave 4: 05; wave 5: 06). The migration takes the highest number on the branch + 1 at execution and is renumbered in wave order (201, 202, 203) at merge; the pgTAP file becomes 62.

Plans:
- [x] 202-01-PLAN.md — `public.project_default_locale(uuid)` RPC for anon/authenticated, one appended migration, red-first pgTAP, RPC census, types (I18N-09) (wave 1)
- [x] 202-02-PLAN.md — `/<base>/…` lands on the unprefixed URL (307, any base); base-agnostic E2E project `voter-locale-prefix` (+3, in the perm anchor), settled `/en/` assertions moved red-first, docs (I18N-08) (wave 1)
- [x] 202-03-PLAN.md — one runtime default: `$lib/i18n` getter/setter, adapters, `toDataObject`/`localizeRow` and name rule read it, `SupabaseDataProvider.getProjectDefaultLocale` (I18N-09) (wave 2)
- [x] 202-04-PLAN.md — the column feeds it: server memo and handle (sole server writer), root loads (browser-only apply), build/column check, criterion-3 follow test, docs, covering run for 03 and 04 (I18N-09) (wave 3)
- [x] 202-05-PLAN.md — Finnish proof: `voter-locale-prefix` against an `fi` overlay build, live column walk en → fi → sv with an adapter-fallback follower (I18N-08, I18N-09) (wave 4)
- [x] 202-06-PLAN.md — Phase close: full-suite E2E run vs the last full run on record with summed deltas, log scan, todos closed, production default carried to 207/210 (wave 5)

**UI hint**: yes

### Phase 203: Candidate Mail in the Candidate's Language and the Instance's Brand
**Goal**: Mail a candidate receives is in the language they use and carries the instance's own name and wording.
**Wave**: B
**Depends on**: Phase 198 (both edit the `account-access` Edge Function). The fallback reads `projects.default_locale` in SQL, which exists today, so it does not wait for Phase 202.
**Requirements**: FIX-04, I18N-12
**Success Criteria** (what must be TRUE):
  1. A candidate's preferred locale is stored with their account when they choose or use a language, and both readers (`getBasicUserData` and `resolve_email_variables`) read the same key (FIX-04).
  2. A mail sent to a candidate by the Admin App or `send-email` is in that candidate's stored locale, and in the project's default locale when none is stored, shown in Inbucket for an fi and an sv candidate (FIX-04).
  3. An account-access mail (sign-in link, recovery link) carries the project's app name and its translation overrides, shown for a project with overrides set (I18N-12).
**Operator**: none (mail is observed in local Inbucket).
**Plans**: 4 plans in 3 waves (migration `00010`, renumbered at merge if wave B merges in another order)

Plans:
- [x] 203-01-PLAN.md — FIX-04/I18N-12 data side: red-first pgTAP (file 61, `63-` after merge); `resolve_email_variables` falls back to `projects.default_locale` for a missing or malformed stored locale and returns it as a fifth column; service-role reader `account_access_mail_settings`; migration numbered highest-on-branch + 1 (renumbered at merge in wave order); `send-email` picks recipient locale → project default → first template; types, lint (wave 1)
- [x] 203-02-PLAN.md — FIX-04 writer: `updateUserSettings` stores `preferred_locale` (supported codes only); `getBasicUserData` reads the same key; the protected Contestant layout load stores a changed, supported request locale before the gates; PERF-03 count kept at one `getUser` (wave 1)
- [x] 203-03-PLAN.md — I18N-12: account-access subjects carry `dynamic.appName` (override or catalogue name, single-line checked), `accountAccess.*` overrides replace sentences per locale as escaped text, locale falls back to the project default; E2E subject constants with the subject change; docs (wave 2, after 203-01)
- [x] 203-04-PLAN.md — New `candidate-mail` E2E project in `PERM_CHAIN_ANCHOR` (stored locale after sign-in, send-email per locale in Inbucket, branded override mail; per-run address tags), one red run with this phase's diffs reverse-applied then green, deferral check for plans 01-03, phase-close full run, todos closed (wave 3)

### Phase 204: Client Error Reporting
**Goal**: An operator sees in the server log the runtime errors candidates and voters hit in their browsers, without collecting personal data.
**Wave**: B
**Depends on**: Phase 198 (both edit `hooks.server.ts`)
**Requirements**: OPS-03
**Success Criteria** (what must be TRUE):
  1. An error thrown in the browser in the Contestant App and in the Voter App, and an unhandled promise rejection, each appear in the server log with the build id and the route id.
  2. The logged record holds no answer, address, name, token or query string, shown by a test that throws an error carrying such data and inspects the record.
  3. A burst of client errors is rate-limited at the endpoint, and the consent position (needed or not for this record) is written down.
**Operator**: none. Seeing the records in the hosted log is part of the runbook rehearsal in Phase 210.
**Plans**: 4 plans in 3 waves (no migration; `hooks.server.ts` not edited; 204-02 optional, droppable)

Plans:
- [x] 204-01-PLAN.md — Closed vocabulary and scrubber, shared capped body reader, token bucket, `POST /api/client-error` writing one JSON `Client error` line to stderr; PII, burst (handler and process runtime) tests with mutants (wave 1)
- [x] 204-02-PLAN.md — Optional PostHog leg: with `ANALYTICS_PROVIDER=posthog` each accepted report also goes to PostHog as an `$exception` event through the relay's queue and provider (no visit id, no `Sec-GPC` forward); covering run deferred to 204-04 (wave 2)
- [x] 204-03-PLAN.md — Browser reporter (`init` listeners for error/unhandledrejection, client `handleError`), relay on the shared reader, wrapper `E2E_DEVSERVER_LOG`, project `client-error-reporting` (5 tests, hydration wait first, build vs `/api/health`) red then green; covering run deferred to 204-04 (wave 2)
- [x] 204-04-PLAN.md — Operator docs with the consent position (and the PostHog leg's), Logs Insights query, tests/README row, CLAUDE.md sentence, deferral premise check, phase-close full run (also 204-02's and 204-03's covering run), log scan of real client errors, todo closed (wave 3)

### Phase 205: Candidate Editing Experience
**Goal**: A candidate fills in their profile and answers quickly and without losing work.
**Wave**: B
**Depends on**: Phase 199 (FIX-06 fixes the ordered-choice `Input` that UX-04 extends), Phase 200 (the Expander and Tabs the grouped and one-view layouts use)
**Requirements**: UX-01, UX-02, UX-03, UX-04
**Success Criteria** (what must be TRUE):
  1. A candidate sees the info questions of their profile grouped under their categories (UX-01).
  2. A candidate's long text answer is saved as they type; navigating away mid-sentence and returning shows the text, with no extra save step (UX-02).
  3. A candidate can answer every opinion question in one view and the answers are saved (UX-03).
  4. A candidate can reorder the chosen values of an ordered multiple-choice answer by pointer and by keyboard, and the order is saved (UX-04).
**Operator**: none.
**Plans**: 7 plans
- [x] 205-01-PLAN.md — the `perm-candidate-editing` dataset and its triad; the profile's info questions grouped under category headings, shown with two or more info categories (UX-01) (wave 1)
- [x] 205-02-PLAN.md — Move up / Move down buttons with focus kept and a live announcement on ordered multiple-choice answers; its E2E runs are made by 205-03 (UX-04) (wave 2)
- [x] 205-03-PLAN.md — the one-view answering page `questions/all` and its entry on the questions overview; one red and one covering run for 02 and 03 (UX-03) (wave 3)
- [x] 205-04-PLAN.md — autosave foundations: `Input`'s textarea commit while typing; the answer store's write queue, `saveAnswers`, `resetUnsaved({ keep })` and same-entity re-merge (UX-02) (wave 4)
- [x] 205-05-PLAN.md — the autosave helper and status line; long-text answers on the profile saved as typed; the covering run for 04 and 05 (UX-02) (wave 5)
- [x] 205-06-PLAN.md — the open answer of an answered question saved as typed on the question page, bound to its question and with a later choice change still confirmed; the a11y scan's draft moved to a choice (UX-02) (wave 6)
- [x] 205-07-PLAN.md — docs, READMEs and todos; the closing full-suite run (wave 7)
**UI hint**: yes

### Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility
**Goal**: A Finnish-, Swedish- or English-speaking candidate meets correct text that fits their screen, and the flow meets WCAG 2.1 AA as a person uses it, not only as the axe scan sees it. This is the phase built for the human reviews: the automated work comes first, the operator sessions are batched at its end, and their findings are fixed after them.
**Wave**: C
**Depends on**: Phase 201, Phase 202, Phase 203, Phase 205 (the last phases that add or change candidate-facing strings and surfaces), Phase 200 (conforming components)
**Requirements**: I18N-11, I18N-10, A11Y-08, A11Y-13
**Success Criteria** (what must be TRUE):
  1. Every entry-flow screen and its longest button labels fit 320 px in fi, sv and en without horizontal scroll or clipped text, shown by a browser test per locale (I18N-11).
  2. **Needs the operator** (end of phase): the Contestant App's fi and sv strings are reviewed by native speakers the operator arranges, the corrections are applied, and the review is recorded with its date and scope (I18N-10).
  3. **Needs the operator** (end of phase): the whole candidate entry flow (registration, sign-in, nomination, profile, answers, preview) is walked by keyboard alone and with a screen reader in fi and en, and the walk is recorded; every defect found is fixed and pinned by a test or a scan (A11Y-08).
  4. **Needs the operator** (end of phase, same sitting as the walk): passwords suggested by Chrome, Firefox and Safari (and the operator's password manager) on the set-password view are recorded, and each passes the rule list, or the rule list is changed so that it does, pinned by a test over the recorded shapes (A11Y-13).
**Operator**: one batched block at the end of the phase: native-speaker review (fi, sv), the keyboard and screen-reader walk (fi, en), the browser-suggested password checks. The agent prepares a walk script and a string export beforehand, and fixes the findings after the block.
**Carried from Phase 200** (200-04 SUMMARY § Carried to Phase 206's manual sitting): the visual sign-off (edge sign-off) of the secondary-derived control edge (`--control-edge-color`) in both themes on shaded and unshaded pages; the stale opt-in `visual-regression` baselines (`voter-results-*`, `contestant-preview-*` and every baseline containing a form control); the native `window.confirm` of PreventNavigation, an axe-unreachable stated limit whose keyboard and screen-reader behaviour belongs to the manual walk.
**Carried from Phase 201** (201-06 SUMMARY § Carried to Phase 206): what a screen reader announces, in English, for the nomination editor's parent group, for Remove and Keep, for the details step's message region and for the editor as a whole (reads rows 4-7); the keyboard-alone walk of row 4 (define a nomination, choose Other and type a name, remove a nomination and keep it again, and press the main button with a card unfinished, each completed with the keyboard alone), for the keyboard walk; the pointer half of row 5 (where focus is after a parent is chosen with the pointer, and that the chosen row's fill can be told from the others in light and dark); the operator's one ruling on `role="status"` for the constituency step's "no election here" sentence and the election step's hint, which has none (row 8); the home's task list, the nominations view's list and the details step's cards under VoiceOver in Safari (row 9); whether a `Button` with an `href` should be announced as a button, for every such Button (row 10); the voter's election page with an election name longer than a phone is wide at 320 px (row 11, carried: see 201-06 evidence); the nominations view's seventh state (no facts in the page data), unreachable because a layout above shows an error view in its place, and the transient rebuild frame after a `changed` refusal, whose loading face alone is scanned, both as stated limits; and the wording of the `changed` message where the election or constituency step shows it after a forwarded refusal ("They are shown here as they are now"). Rows 12 and 13 (visual baselines, native review) are already Phase 206's.
**Carried from v2.16 Phases 178 and 179** (operator ruling 2026-11-30, `.planning/v2.16-OPERATOR-DECISIONS-2026-11-30.md`): the password managers in two browsers (with A11Y-13); the 65 s resend against the server's 60; the confirm page between a mailed link and its verification; the rendered-screen details of 178-09 to 178-19; a passwordless project-scope user through the set-password gate; CI1 in its five variants and CI2 in both themes at phone and desktop width, and the "Use a different address" mis-press on CI1 (all in the manual walk).
**Plans**: 13 plans in 9 waves (wave 1: 01, 05, 07, 08; wave 2: 02; wave 3: 03; wave 4: 04; wave 5: 06, 09; wave 6: 10; wave 7: 11; gap round: wave 8: 12; wave 9: 13). Agent plans first, one operator checkpoint plan (10), the review apply (11), then the fixes as `/gsd-plan-phase 206 --gaps` (D-79). No plan closes red. No full run in plans 01-11: each ends with targeted or covering runs and deltas against `209-full-2` (973; +39 `contestant-entry-phone`, +4 `contestant-identity-provider`). **The phase closes only after the gap round's last plan makes the one full-suite run; the gap round runs even with zero findings.**, complete 2026-12-08 (13/13)

Plans:
- [x] 206-01-PLAN.md — Shared clipped-text step `pageGeometry.expectNothingClipped`, editor delegate, en nominations phone tests, the run-record checker every later verify reads (no verify reruns E2E); red under the clip plant, `perm-contestant-nominations` green (I18N-11) (wave 1)
- [x] 206-02-PLAN.md — `localePath` and the locale on every entry, answer and preview page object; unconditional covering `perm-closed-project` run over every consumer (I18N-11) (wave 2)
- [x] 206-03-PLAN.md — +39 fi/sv/en 320 px tests in `contestant-entry-phone` with the stored-language restore; red under the plant, fix list, layout-first fixes, the covering map (shared component, contestant screen, shortened string), green (I18N-11) (wave 3)
- [x] 206-04-PLAN.md — CI1 views at 320 px in fi and sv in `contestant-identity-provider` (+4), red then green; fixes covered by plan 03's map (I18N-11) (wave 4)
- [x] 206-05-PLAN.md — Review tooling: CSV, key-to-screen map with use-based scope (every namespace in the Contestant App's import closure, root layout and error view included), fi/sv sheet export, text-only apply with refusals; input formats fixed (I18N-10) (wave 1)
- [x] 206-06-PLAN.md — Opt-in screenshot project, measured width limits, the fi/sv sheets and reviewers' pack in `206-review/` (I18N-10) (wave 5)
- [x] 206-07-PLAN.md — Browser-suggested password shape harness with the sitting guard (browsers and the manager) (A11Y-13) (wave 1)
- [x] 206-08-PLAN.md — Walk script `206-WALK.md` (flow in fi/en, every carried row, two rulings, password form) and `manual-walk-setup.ts` (A11Y-08, A11Y-13) (wave 1)
- [x] 206-09-PLAN.md — Visual baselines regenerated in the pinned container, verified; one repair of the procedure allowed (A11Y-08, carried P200) (wave 5)
- [x] 206-10-PLAN.md — Operator checkpoint: the sitting, `206-FINDINGS.md` ("gap round required"), recorded shapes (I18N-10, A11Y-08, A11Y-13) (wave 6, `autonomous: false`)
- [x] 206-11-PLAN.md — Returned review sheets applied as text only, guards, targeted runs of fi/sv-reading projects (I18N-10) (wave 7)
- [x] 206-12-PLAN.md — Gap round, F-01: a `Button` with an `href` announced as a link (`role` per element: none on `<a href>`, `link` on the disabled `<a>`, `button` on `<button>`), unit tests red first, href-Button locators moved to `link` and seen red with the old role planted, targeted runs of the affected and scan projects (A11Y-08) (wave 8)
- [x] 206-13-PLAN.md — Gap round close: F-02 (C.16–C.19) and F-03 (C.20) carried by name to 207-09 with the local coverage map, dialog-focus item filed; the phase's one full-suite run `206-full` reconciled against `207-full` (1017) plus deltas (1018 at planning); I18N-11 and A11Y-08 ticked, I18N-10 and A11Y-13 waived (OD-206-10-2, OD-206-10-1), 207-09 repointed to the `206-full` HEAD, todos closed by part, phase complete (I18N-10, I18N-11, A11Y-08, A11Y-13) (wave 9)
**UI hint**: yes

### Phase 207: Portrait Caching and Election-Scale Load
**Goal**: The stack is known, by measurement on staging, to serve the launch-day candidate rush, and the results page does not refetch portraits.
**Wave**: C
**Depends on**: Phase 198 (the lookups and round trip under load), Phase 205 (autosave sets how often a candidate saves), Phase 196 (staging on the new keys)
**Requirements**: PERF-04, LOAD-05, LOAD-06
**Success Criteria** (what must be TRUE):
  1. Portrait caching (cache headers, or a CDN origin in `infra/modules/` with its invalidation and CSP) is written and proven locally or by plan before any apply; the load-test scripts for candidate sign-in, profile save and answer save at election scale (several thousand candidates, a launch-day burst) are written and dry-run locally.
  2. **Needs the operator** (end of phase, attended Terraform/AWS session 1): the portrait change is applied to staging; a second fetch of a portrait on a results page is served from the browser cache or the CDN, shown by its response headers, and the load check records the storage egress per voter journey against the 188-18 figure of about 30 MB (PERF-04).
  3. **Needs the operator** (same session): the load test runs against a staging copy and its measured limits are recorded with the stack's configuration and the date (LOAD-05).
  4. **Needs the operator** (attended session 2, only if a limit is below the expected peak): the limit is raised or mitigated (a code change made between the sessions, or a hosted setting changed through Terraform), and a re-run of the same test shows the peak served (LOAD-06).
  5. The test is repeatable from the repository by a documented command, so the runbook can call it before launch.
**Operator**: one or two attended sessions at the end of the phase, on the operator's machine and AWS session: the Terraform apply of the portrait change, the staging load run, and (if needed) the limit change and re-run.
**Carried from Phase 202** (202-05 Task 2, not made in wave B; see `202-06-full-run.md` § Not covered by the browser): the served column walk — on a served instance (the `fi` overlay or staging), change `projects.default_locale` en → fi → sv and see, after the 60 s memo, the served `defaultLocale` and an election name's fallback follow it, with the build/column disagreement line logged only on disagreement. The RPC half, the follow unit test and the disagreement line under the `fi` overlay are already green. Phase 206's sitting did not serve the `fi` build (206 C.20), so it stays here.
**Carried from Phase 206** (206-FINDINGS F-02, F-03; `206-13-carry.md`): walked on staging with the provider's test identities, fi and en, keyboard and screen reader, light and dark, phone and desktop; a non-pass outcome becomes a pending todo naming A11Y-08. C.16: the selector's identity-provider panel at phone width, laid out without overflow and acceptable. C.17: CI2 in its three classes (cancelled, retry, noRetry), one anchor per surface, no overflow, readable contrast, the contact-support text a link. C.18: CI1 in its five variants, the same, with the party option reading "A party or constituency association" / "Puolue tai valitsijayhdistys". C.19: CI1 with a pending address, "Use a different address" pressed by mistake: the one-way switch acceptable, with Log out or a new address as the way out. C.20 is the Phase 202 walk above.
**Carried from Phase 199** (199-01 SUMMARY): the answering flow now sends one extra background entity request (`__data.json`) per question-to-question move (FIX-05's refresh), and the full-load hydration of the questions overview measured about 5 to 6 s in dev mode; both belong in the load model (LOAD-05/06).
**Plans**: 15/15 plans complete in 10 waves (wave 1: 01, 06; wave 2: 03, 04; wave 3: 05; wave 4: 02, 07; wave 5: 08; wave 6: 09, the operator checkpoint; gap round for LOAD-06: wave 7: 10; wave 8: 11, 14; wave 9: 12, operator session 2; wave 10: 13, the CI evidence run; code-review gap closure: 15, after 13)

Plans:
**Wave 1**
- [x] 207-01-PLAN.md — PERF-04: thumbnail rendition URLs in `parseStoredImage`, one `31536000, immutable` upload lifetime (app writers and dev-seed), Avatar falls back to the original; unit and component tests, docs
- [x] 207-06-PLAN.md — LOAD-05/PERF-04: harness `common.sh` (pinned image and staging ref), `--add-host`, local Supabase origin, `--no-relay`, bytes per journey, renditions staging journey, local voter smoke

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 207-03-PLAN.md — D-86: the autosave follow-up write binds to the staged entity (`answerSaver`), red-first unit tests, todo closed (wave 2)
- [x] 207-04-PLAN.md — LOAD-05: dev-seed portraits-off switch and the `load` / `load-served` templates (wave 2)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 207-05-PLAN.md — LOAD-05: project-scoped seed teardown; `load-accounts` CLI (staging-ref gate, paged teardown, verify-clean); local integration (wave 3)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 207-02-PLAN.md — PERF-04: `voter-portrait-cache` E2E (CDP, red against the old URL builder, then green) and the covering `perm-closed-project` run over plans 01, 03, 04, 05 (wave 4)
- [x] 207-07-PLAN.md — LOAD-05: measured question-move shape, `candidate-journey.js` + `candidate-load-check.sh` (sub-budget first step), candidate figure, README SC5 command, local dry run (wave 4)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 207-08-PLAN.md — Session-1 script with stubbed self-test and guide (staging-host gate, zero read-back gates); the phase's full-suite E2E run (expected 974) and VALIDATION (wave 5)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 207-09-PLAN.md — Operator session 1 (checkpoint, not autonomous): choices, the staging sitting, evidence; LOAD-06 met or routed to `/gsd-plan-phase 207 --gaps` (wave 6)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 207-10-PLAN.md — LOAD-06 gap: the governing key confirmed (`rate_limit_token_refresh`), raised to 600 in the staging Supabase tfvars with a module test; k6 counts refusals; the k6 container named; the load-check README (wave 7)

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 207-11-PLAN.md — LOAD-06 gap: the session script applies the auth limit through Terraform (one-change gate, re-plan, read-back), budgets from the binding key, records k6 refusals, gates on native terraform, deploys a snapshot (wave 8)
- [x] 207-14-PLAN.md — LOAD-06 gap: the token limit and its sizing rule in the example root, the hosted-settings and authentication pages, and the pre-launch todo, which routes the verify budget to phase 210 (wave 8, beside 11)

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 207-12-PLAN.md — LOAD-06 gap: the phase's full-suite run, operator session 2 on staging (checkpoint, not autonomous), evidence and the LOAD-06 decision (wave 9)

**Wave 10** *(blocked on Wave 9 completion)*
- [x] 207-13-PLAN.md — The phase-end CI evidence run through `ci-evidence/207-final` (checkpoint, not autonomous), read job by job (wave 10)

**Code-review gap closure** *(after Wave 10)*
- [x] 207-15-PLAN.md — Decision 207-15-A: WR-01, 03, 04, 05, 06 fixed, WR-02 documented and routed to phase 210, the verifier's human items routed to phase 210; two load-exposed fixes; the phase's full run `207-final-full-5` (1018/1018)

### Phase 208: Admin Candidate Management
**Goal**: An administrator handles the candidate support cases of a running election in the Admin App instead of the Supabase dashboard.
**Wave**: C
**Depends on**: Phase 199 (FIX-05: the candidate sees an administrator's change on their next navigation)
**Requirements**: ADMIN-04
**Success Criteria** (what must be TRUE):
  1. An administrator can list the project's candidates, search them by name, and open one.
  2. An administrator can fix a candidate's account data (such as the address) and entity data (such as the name), and the candidate sees the change on their next navigation.
  3. Only a holder of an admin grant on the project reaches these screens, shown by an E2E refusal of a candidate and of another project's admin.
**Operator**: none (one flag for the operator, recorded in 208-05/208-11 SUMMARY: the row-version guard refuses a contestant's save after any admin write to the row, disjoint fields included).
**Plans**: 11 plans in 9 waves (wave 1: 01, 02, 03; then 04, 05, 06, 07, 08, 09, 10, 11 in sequence, so that no plan's commits land during another's covering run), revised after the plan check
- [x] 208-01-PLAN.md — audit log, identifier mask, admin write RPCs with the OV007 version guard (migration A, pgTAP) (wave 1)
- [x] 208-02-PLAN.md — E2E foundation: reserved base rows, `admin-contestants` project, personas (wave 1)
- [x] 208-03-PLAN.md — Edge foundation: shared modules moved, `IDENTITY_MATCH_MASK` + Terraform attribute, `contestant-admin` contract; trufflehog exclusion moved with `signInLink.test.ts` (wave 1)
- [x] 208-04-PLAN.md — service-role SQL: list page, account summary, reveal, link request (privileged refusal on the account and invitation paths), address check (migration B, pgTAP) (wave 2)
- [x] 208-05-PLAN.md — contestant-side version guard: `upsert_answers` / `update_entity_properties`, writer and state chaining; lock (OV002) asked before the version (OV007) (migration C) (wave 3)
- [x] 208-06-PLAN.md — `contestant-admin` Edge Function operations and gate; covering run (wave 4)
- [x] 208-07-PLAN.md — contestant "changed elsewhere" UX; version-guard spec; covering run (wave 5)
- [x] 208-08-PLAN.md — admin writer methods, list query, column map, routes, `adminApp.contestants` catalogues; version-guarded portrait upload (wave 6)
- [x] 208-09-PLAN.md — contestant list page (tabs, search, filters, paging) with E2E and scans (wave 7)
- [x] 208-10-PLAN.md — contestant page (account fixes, entity fields, history) with E2E (SC1-SC3) and scans; per-locale name inputs merged into the stored object; entity-fix and account/link tests in separate tasks (wave 8)
- [x] 208-11-PLAN.md — docs, todo note, OV007 in the database skill, phase-closing full-suite run (wave 9)
**UI hint**: yes

### Phase 208.1: Admin Act-As in the Contestant App (INSERTED)
**Goal**: An administrator edits what a contestant can edit themselves (profile, info questions, opinion answers, nominations) by opening the Contestant App for that contestant, without ever acting as the contestant's account.
**Wave**: C
**Depends on**: Phase 208 (the admin contestant page the act-as entry sits on, the version-guarded saves and the audit log)
**Requirements**: ADMIN-07
**Context**: decisions D-30..D-36 of `phases/208-admin-candidate-management/208-CONTEXT.md` (split from Phase 208 on 2026-12-02).
**Success Criteria** (what must be TRUE):
  1. From the admin contestant page, "Open in Contestant App" opens the profile, info-question, opinion-answer and nomination editors for that entity in the same tab, under a persistent banner naming the contestant; "Exit to Admin App" returns to that contestant page. It works for a contestant with no account (keyed on the entity).
  2. Writes run under the admin's own grant; no session is minted for the contestant. The contestant's personal gates (set password, terms of use, address prompt) are skipped and never answered for them; password and logout stay theirs.
  3. The admin can write while the Contestant App is closed or answers are locked, the banner says so, and the contestant stays locked.
  4. Act-as saves follow the version guard (D-15) and are audit-logged (D-17); a candidate and another project's admin are refused act-as, shown by E2E.
**Operator**: none.
**Plans**: 9 plans in 9 waves (in sequence, so that no plan's commits land during another's covering run)
- [x] 208.1-01-PLAN.md — database: admin read RPCs, audit in the three contestant writers, `profile.write`, migration 00020, pgTAP `70-act-as` (four roles × three locks, audit rows, D-47); covering run (wave 1)
- [x] 208.1-02-PLAN.md — `lib/auth/actAs.ts` (`isActAs`, `contestantLockOf`), the writer's `asAdmin` reads, `profile.write` and `color` history labels, the open-link label (wave 2)
- [x] 208.1-03-PLAN.md — server: protected-layout act-as branch (no contestant gates, admin gates kept), entity-less admin pages to the contestant list (D-46, `invitation-landing` red first), entity load's admin read, nomination scope editable in act-as; covering run (wave 3)
- [x] 208.1-04-PLAN.md — contestant context: `actAs` accessor, effective locks, act-as entity, admin reads on reload and parent options (wave 4)
- [x] 208.1-05-PLAN.md — `ActAsBanner` (name, lock, Exit; Log out hidden) in seven locales, mounted on every entity page; names read-only in act-as (wave 5)
- [x] 208.1-06-PLAN.md — closed-app bypass, address task hidden, "Open in Contestant App" on the admin page; covering run for 03-06 (wave 6)
- [x] 208.1-07-PLAN.md — E2E `perm-candidate-editing/act-as-locks.spec.ts`: writes under each lock and the closed app, banner names it, contestant stays locked (wave 7)
- [x] 208.1-08-PLAN.md — E2E `admin-contestants` act-as: entry/exit, four editors, no gates or session, version guard both ways, audit, refusals, scans (wave 8)
- [x] 208.1-09-PLAN.md — docs and skills, unit and pgTAP suites, phase-closing full run against `208-full-2` (wave 9)
**UI hint**: yes

### Phase 209: Admin Nomination Review and Party Confirmation
**Goal**: An administrator keeps candidates' self-defined nominations correct, including the parent parties they asked for.
**Wave**: D
**Depends on**: Phase 201 (NOM-09's concurrency guarantee and the bounded write path), Phase 208 (the candidate screens these extend), Phase 208.1 (act-as, through which contestant-editable data is corrected)
**Requirements**: ADMIN-05, ADMIN-06, ADMIN-08 (added 2026-12-04, see 209-CONTEXT.md)
**Success Criteria** (what must be TRUE):
  1. An administrator sees a queue of the parent parties candidates requested and can confirm or reject each; the candidate's nomination shows the outcome (ADMIN-05).
  2. An administrator can view a candidate's nominations and correct them, and an editor the candidate has open does not overwrite the correction (ADMIN-06).
  3. A contestant can request a name change from the profile; an administrator approves or rejects it from the same queue, and the contestant sees and is mailed the outcome (ADMIN-08).
  4. The admin screens pass the axe scan and their E2E tests are in the full suite.
**Operator**: none.
**Plans**: 16 plans in 13 waves
- [x] 209-01-PLAN.md — `contestant_requests` (name requests, outcome notices), dismissal triggers, request/notice/panel reads, name key, audit actions; migration 00021, pgTAP 71, covering run (wave 1)
- [x] 209-02-PLAN.md — `admin_nomination_actions`: link/create/accept/reject/confirm/unconfirm/symbol/merge/delete/approve-name/reject-name, per-row atomic and audited; migration 00022, pgTAP 72 (wave 2)
- [x] 209-03-PLAN.md — `admin_pending_tasks` queue read (five kinds, grouping, accept effect) and the service-role notice claim; migration 00023, pgTAP 73 (wave 3)
- [x] 209-04-PLAN.md — seven-locale request-outcome mail and the `contestant-admin` `notify` operation (wave 1)
- [x] 209-05-PLAN.md — generic `AdminTable` with selection; `ContestantTable` as an unchanged wrapper (wave 1)
- [x] 209-06-PLAN.md — `EntityProfileFields` extracted from the contestant profile, DOM unchanged; perm-candidate-editing run (wave 1)
- [x] 209-07-PLAN.md — app-shared schemas, admin/contestant writer methods, audit-action mirror with history labels (wave 4)
- [x] 209-08-PLAN.md — Pending tasks page: route, navigation, URL query, columns, load and listing; covering run (wave 5)
- [x] 209-09-PLAN.md — queue selection, bulk Accept/Reject, `apply` action, per-row report, outcome mail (wave 6)
- [x] 209-10-PLAN.md — single-row resolve/link/create-party (with logo upload after create)/merge/confirm/delete/approve/reject dialogs (wave 7)
- [x] 209-11-PLAN.md — Nominations panel on the admin contestant page: symbol, confirm, Confirm all, Edit nominations (wave 8)
- [x] 209-12-PLAN.md — notices helper; contestant name-change request, pending state and outcome on the profile, act-as read-only; perm-candidate-editing run (wave 9)
- [x] 209-13-PLAN.md — parent-request outcome notices on the nominations page, act-as read-only; perm-candidate-editing run (wave 10)
- [x] 209-14-PLAN.md — E2E project `admin-nomination-review`: reserved rows, queue and dataset tests, eight scan pairs, red/green, covering run (wave 11)
- [x] 209-15-PLAN.md — E2E panel, conflict proof of SC2, name-change flow and six scan pairs, red/green (wave 12)
- [x] 209-16-PLAN.md — docs (developer and Publishers' Guide), skills, unit and pgTAP suites, phase-closing full run against `208.1-full` (wave 13)
**UI hint**: yes

### Phase 210: Launch Runbook
**Goal**: An operator can open, run and close the Contestant App for Nuorten vaalikone 2027 from a written procedure.
**Wave**: E
**Depends on**: Phase 204 (where client errors are read), Phase 207 (the measured limits and the load command), Phase 209 (the admin tools the runbook's support steps use)
**Requirements**: OPS-04
**Success Criteria** (what must be TRUE):
  1. The runbook covers opening the Contestant App, locking answers, re-opening, and an incident (rollback, maintenance page), each step naming its command or setting, and the pre-launch auth checks of todo `2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`.
  2. **Needs the operator** (end of phase, attended session): the rollback and the maintenance page are each exercised once on staging, and a client error is seen in the hosted log and, where staging forwards analytics to PostHog, as an `$exception` event in PostHog (operator decision 2026-12-01).
  3. **Needs the operator** (same session): the pre-launch auth checks are run once against the production project, with dated results.
  4. **Needs the operator**: the operator approves the runbook as the launch procedure.
**Operator**: one attended session at the end of the phase: the staging rehearsal, the production pre-launch checks, the approval.
**Plans**: 10/10 plans complete; 10 plans in 7 waves (wave 1: 01, 02; wave 2: 03, 04; wave 3: 05; wave 4: 06, which starts once 207-09's session-1 evidence exists; wave 5: 07; gap round from verification: wave 6: 08, 09; wave 7: 10). Plans 01 to 05 need no operator; no E2E run until 07's full run. The gap round changes no served path, so 07's full run stands.

Plans:
**Wave 1**
- [x] 210-01-PLAN.md — The settings command `infra/scripts/contestant-access.sql` (read, four keys, guarded write and read-back) with its isolated-instance check red against four mutants, wired into CI's sql-lint (wave 1)
- [x] 210-02-PLAN.md — `posthog-read.sh --mode exception-count`: the `$exception` count of one probe build, red first, with its refusals and the fifth question (wave 1)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 210-03-PLAN.md — The runbook page `developers-guide/deployment/contestant-app-launch` (closing the production app before launch as a hand step), links from four pages, the infra README rows, and the navigation entry committed from the index alone (wave 2)
- [x] 210-04-PLAN.md — Local checks 2 and 3 and the maintenance title; the sitting script `evidence/210-session.sh`, its core and staging rehearsal part, with the stubbed self-test (wave 2)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 210-05-PLAN.md — The sitting's attended parts: staging auth checks, and the production checks that write nothing (read-only transactions, a no-write self-test case); the operator's guide (wave 3)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 210-06-PLAN.md — Operator sitting: capacity figure from 207's evidence, the staging rehearsal (unattended-capable), the attended staging auth and production read-only checks, the operator's approval (wave 4, not autonomous)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 210-07-PLAN.md — Close: the session evidence, dated docs observations, the budget residual, the todo, OPS-04, and the phase's one full-suite run against `206-full` + 0 (wave 5)

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 210-08-PLAN.md — Gap closure, SC1: the project id exported before the production checks and bound in checks 4 and 5 (WR-04), the rollback's digest status read directly (WR-03), the budget as not yet measured (WR-05), the changed commands on record for re-approval (wave 6)
- [x] 210-09-PLAN.md — Gap closure, SC2: the sitting's `exception-count` part, the PostHog count of the rehearsal's client error read with the operator's key or waived by the operator's ruling, the todo (wave 6, not autonomous)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 210-10-PLAN.md — Gap closure: the PostHog outcome on the runbook, the operator's re-approval of the corrected commands, OPS-04 from the evidence (wave 7, not autonomous)

## Operator touchpoints

Every step that needs the operator, by wave. Wave C holds the review and staging block, wave E the launch block. Waves A, B and D need no operator (only the routine approvals of the GSD workflow, which this list does not repeat).

| Wave | Phase | Touchpoint | Kind | When in the phase |
|------|-------|-----------|------|-------------------|
| (before A) | 196 | v2.17 Phase 189.1.2's own sittings (key switch, legacy keys disabled) | Terraform/hosted settings, in the `deployment` workstream | Before Phase 196 can close; scheduled by that workstream |
| C | 206 | Native-speaker review of the Contestant App's fi and sv strings (I18N-10) | Review the operator arranges | End of phase |
| C | 206 | Keyboard-only and screen-reader walk of the candidate entry flow in fi and en (A11Y-08) | Manual session | End of phase, one sitting with the next row |
| C | 206 | Browser- and password-manager-suggested passwords on the set-password view, in Chrome, Firefox and Safari (A11Y-13) | Manual browser session | End of phase, same sitting |
| C | 207 | Terraform apply of portrait caching to staging, and the header and egress measurement (PERF-04) | Attended Terraform/AWS session on the operator's machine | End of phase, session 1 |
| C | 207 | Load test against a staging copy, limits recorded (LOAD-05) | Attended staging session | End of phase, session 1 |
| C | 207 | Raising a limit (hosted setting through Terraform, or a deployed fix) and the re-run (LOAD-06), only if needed | Attended Terraform/AWS session | End of phase, session 2 |
| E | 210 | Rollback and maintenance-page rehearsal on staging; client error seen in the hosted log and in PostHog where staging forwards to it (OPS-04, OPS-03) | Attended AWS/staging session | End of phase |
| E | 210 | Pre-launch auth checks on the production project (OPS-04) | Hosted production project | End of phase, same session |
| E | 210 | Approval of the runbook as the launch procedure (OPS-04) | Approval | End of phase |

The wave C rows fall into two blocks the operator can schedule on the same days: the human-review sitting of Phase 206 and the AWS session(s) of Phase 207.

## Coverage

Every requirement of `REQUIREMENTS.md` is mapped to exactly one phase: 40 of 40.

| Phase | Wave | Requirements | Count |
|-------|------|--------------|-------|
| 196 | A | OPS-01, OPS-02 | 2 |
| 197 | A | PERF-05 | 1 |
| 198 | A | PERF-02, PERF-03 | 2 |
| 199 | A | FIX-05, FIX-06, FIX-07, FIX-08, FIX-09, FIX-10 | 6 |
| 200 | A | A11Y-09, A11Y-10, A11Y-11, A11Y-12 | 4 |
| 201 | B | NOM-09, NOM-10, NOM-11, NOM-12 | 4 |
| 202 | B | I18N-08, I18N-09 | 2 |
| 203 | B | FIX-04, I18N-12 | 2 |
| 204 | B | OPS-03 | 1 |
| 205 | B | UX-01, UX-02, UX-03, UX-04 | 4 |
| 206 | C | I18N-10, I18N-11, A11Y-08, A11Y-13 | 4 |
| 207 | C | PERF-04, LOAD-05, LOAD-06 | 3 |
| 208 | C | ADMIN-04 | 1 |
| 208.1 | C | ADMIN-07 | 1 |
| 209 | D | ADMIN-05, ADMIN-06, ADMIN-08 | 3 |
| 210 | E | OPS-04 | 1 |
| Total | | | 40 |

Placement notes: FIX-04 sits with I18N-12 because both are the candidate's mail. PERF-04 sits with the load test rather than with PERF-02/03 because its proof is a Terraform apply and a staging measurement, which batch into the same operator session as the load runs; it still precedes LOAD-05 inside the phase, as the operator's ordering asks. A11Y-10 (scan coverage, automated) moved to Phase 200 and A11Y-13 (real browsers, manual) to Phase 206, so the accessibility work splits into an automated wave-A phase and the operator's sitting.

## Progress

| Phase | Wave | Plans Complete | Status | Completed |
|-------|------|----------------|--------|-----------|
| 196. Prerequisites Verified | A | 1/1 | Complete | 2026-11-30 |
| 197. Slow First Route Load Fixed | A | 7/7 (05, 06 skipped) | Complete (closed on evidence, operator decision 2026-11-29) | 2026-11-29 |
| 198. Account Lookups and Session Round Trip | A | 3/3 | Complete | 2026-11-29 |
| 199. Correctness Fixes | A | 7/7 | Complete | 2026-11-29 |
| 200. Accessible Component Patterns and Scan Coverage | A | 4/4 | Complete | 2026-11-29 |
| 201. Nomination Editor Integrity | B | 7/7 | Complete (verified passed; `waveB-final-full` 872/872) | 2026-12-02 |
| 202. Finnish Default Locale from One Source | B | 6/6 | Complete (verified passed; `waveB-final-full` 872/872) | 2026-12-02 |
| 203. Candidate Mail in the Candidate's Language and the Instance's Brand | B | 4/4 | Complete (verified passed; `waveB-final-full` 872/872) | 2026-12-02 |
| 204. Client Error Reporting | B | 4/4 | Complete (verified passed; `waveB-final-full` 872/872; frame fix `waveB-204-frames-green`) | 2026-12-02 |
| 205. Candidate Editing Experience | B | 7/7 | Complete (verified passed; `waveB-final-full` 872/872) | 2026-12-02 |
| 206. Candidate Flow Sign-off — Language, Fit and Accessibility | C | 13/13 | Complete (full run `206-full` 1018/1018; C.16–C.20 carried to 207-09) | 2026-12-08 |
| 207. Portrait Caching and Election-Scale Load | C | 15/15 | Complete (verified passed, 3 human items routed to 210-07; `207-final-full-5` 1018/1018; CI 48626024304) | 2026-12-10 |
| 208. Admin Candidate Management | C | 11/11 | Complete (verified passed; review fixes; `208-full-2` 911/911) | 2026-12-03 |
| 208.1. Admin Act-As in the Contestant App (INSERTED) | C | 9/9 | Complete (verified passed 4/4; `208.1-full` 926/926) | 2026-12-04 |
| 209. Admin Nomination Review and Party Confirmation | D | 16/16 | Complete (verified passed 4/4; review fixes; `209-full-2` 973/973) | 2026-12-05 |
| 210. Launch Runbook | E | 10/10 | Complete    | 2026-12-11 |
