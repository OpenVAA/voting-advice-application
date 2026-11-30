# Roadmap: OpenVAA

This file is the roadmap of the `contestant-production` workstream (branch `planning/v2.18-contestant-production`). It holds one milestone. The roadmap at the top of `.planning/` holds milestone v2.16 and the `deployment` workstream holds v2.17; this file repeats neither. Phase numbers are shared across the workstreams and the downstream repository: 181 to 190 are v2.17's and 191 to 195 the `nuorten-2027` workstream's (in `deploy-nuortenvaalikone`), so this milestone starts at 196.

## v2.18 Contestant App — Production Readiness for Nuorten vaalikone 2027

**Phases 196 to 211, planned, in five parallel waves (A to E).** Phase 211 was added on 2026-11-30.

**Milestone goal:** The Contestant App is ready for the Nuorten vaalikone 2027 deployment: candidates of the 2027 parliamentary election register themselves with bank ID, define their own nomination (one constituency, a parent party from the imported parties), and fill in their profile and answers in fi, sv or en. The milestone has 48 requirements (OPS 4, FIX 7, NOM 4, PERF 4, LOAD 2, I18N 5, A11Y 6, UX 4, ADMIN 3, PRIV 9) in 16 phases.

**Sources.** `REQUIREMENTS.md` in this directory is the source of truth; each requirement names the pending todo(s) it discharges in `.planning/todos/pending/`. The deployment shape is the operator's of 2026-11-28: candidates only, bank-ID self-registration never combined with a candidate bulk import, candidates edit their own nominations, elections/constituencies/parties/questions by bulk import, locales fi, sv, en with Finnish the default. The Idura integration is outside this milestone.

**Operator rulings that shape this roadmap (2026-11-28).**

- OPS-01/OPS-02 first; PERF-05 early; LOAD-05/06 after PERF-02..04 and before the runbook; ADMIN-04..06 late; OPS-04 last.
- Maximise parallelism: each phase's **Depends on** line lists only true dependencies (a capability or a file area the phase needs settled), and the phases are grouped into waves under § Parallel waves. Phases that edit the same area are kept out of the same wave where the overlap is visible.
- Batch operator interventions: every step that needs the operator sits at the end of its phase, or in a phase built for it, is marked **needs the operator**, and is listed by wave under § Operator touchpoints. Terraform and AWS work is an operator-attended session on a local machine with an AWS session the operator provides.

**Standing rules, inherited by every phase below.**

- The cardinal E2E rule holds: no failing E2E test, a test that did not run counts as failed, and there is no known-flaky exemption. Within a phase, plans make targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run after the plan's last code commit); the phase's final plan, or its verification, makes one complete full-suite run judged against the last full run with the summed test-count deltas (CLAUDE.md, operator ruling of 2026-11-09).
- **The closing full run of every phase other than 196 and 197 waits for PERF-05 (Phase 197).** Their work runs in parallel with 197; only their close is gated. This is a gate on closing, not a work dependency, so it is not repeated on each **Depends on** line.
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

**UI hint.** Phases 199, 200, 201, 202, 205, 206, 208, 209 and 211 carry it.

## Phases

- [ ] **Phase 196: Prerequisites Verified** - The keys move of v2.17 Phase 189.1.2 and v2.16 Phases 178 and 179 are verified complete and recorded (OPS-01, OPS-02)
- [ ] **Phase 197: Slow First Route Load Fixed** - The intermittent slow first route load that turns full E2E runs red has a named root cause and a fix shown by a negative control (PERF-05)
- [ ] **Phase 198: Account Lookups and Session Round Trip** - Sign-in and link-request account lookups use an index, and a protected page load makes one `getUser()` call (PERF-02, PERF-03)
- [ ] **Phase 199: Correctness Fixes** - Stale entity after an admin change, the ordered-choice crash, 320 px overflow, drawer Escape, link lists and missing translation params are fixed (FIX-05, FIX-06, FIX-07, FIX-08, FIX-09, FIX-10)
- [ ] **Phase 200: Accessible Component Patterns and Scan Coverage** - Tabs and Expander follow their APG patterns, control edges meet 3:1, and the unscanned modal and empty states are scanned (A11Y-09, A11Y-10, A11Y-11, A11Y-12)
- [ ] **Phase 201: Nomination Editor Integrity** - A candidate's nomination save never destroys an administrator's concurrent change, the write path is bounded in the database, and the untested editor states are reached (NOM-09, NOM-10, NOM-11, NOM-12)
- [ ] **Phase 202: Finnish Default Locale from One Source** - A Finnish-default instance serves Finnish unprefixed and sv/en under prefixes, with `projects.default_locale` the one source of the default (I18N-08, I18N-09)
- [ ] **Phase 203: Candidate Mail in the Candidate's Language and the Instance's Brand** - A candidate's preferred locale is stored and used by every mail sent to them, and account-access mails carry the project's app name and overrides (FIX-04, I18N-12)
- [ ] **Phase 204: Client Error Reporting** - Client-side runtime errors of the Contestant and Voter Apps reach the server log with build id and route and no personal data (OPS-03)
- [ ] **Phase 205: Candidate Editing Experience** - Info questions by category, textarea autosave, one-view opinion answering and reorderable ordered choices (UX-01, UX-02, UX-03, UX-04)
- [ ] **Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility** - The entry flow fits 320 px in fi, sv and en; fi and sv strings are native-reviewed; the flow is walked by keyboard and screen reader and browser-suggested passwords are checked; every finding is fixed (I18N-10, I18N-11, A11Y-08, A11Y-13)
- [ ] **Phase 207: Portrait Caching and Election-Scale Load** - Portraits are cached, and candidate sign-in, profile save and answer save are measured at election scale on staging with the launch-day peak shown served (PERF-04, LOAD-05, LOAD-06)
- [ ] **Phase 208: Admin Candidate Management** - An administrator lists, searches and opens candidates in the Admin App and fixes their account and entity data (ADMIN-04)
- [ ] **Phase 209: Admin Nomination Review and Party Confirmation** - An administrator confirms or rejects requested parent parties and views and corrects a candidate's nominations (ADMIN-05, ADMIN-06)
- [ ] **Phase 210: Launch Runbook** - An operator runbook covers opening, locking, re-opening, incidents and the pre-launch checks on the production project (OPS-04)
- [ ] **Phase 211: Privacy Compliance — Consent, Pageview and Retention** - Pageviews are counted by the server, every app asks its own opt-in, the voter prompt is explicit consent that describes the live configuration, and every kept address and event has a retention period (PRIV-01 to PRIV-09)

## Parallel waves

A wave's phases have no dependency on each other and can run at the same time. A phase can start as soon as the phases on its **Depends on** line are complete, so a phase may start before its whole previous wave has closed; the waves are the earliest schedule when every phase takes the same time. Every phase of waves A to E closes only after Phase 197 is green (standing rule).

| Wave | Phases | Why they can run together | Overlap watched |
|------|--------|---------------------------|-----------------|
| A | 196, 197, 198, 199, 200 | No phase depends on another: 196 is records only, 197 the E2E harness and dev server, 198 the database lookups and the server auth hook, 199 contestant and voter bug fixes, 200 the shared Tabs/Expander components, theme contrast and the scan family. | 198 (server side of the protected-route `getUser()`) and 199's FIX-05 (the client's entity refresh on navigation) both reach the protected Contestant layout; their plans name the files each owns. 199 FIX-10 and 202 both touch `lib/i18n`, so 202 waits for 199. |
| B | 201, 202, 203, 204, 205, 211 | 201 the nomination editor and its RPCs; 202 Paraglide's base locale, `lib/i18n/init.ts` and the adapters' default; 203 the user's metadata, `send-email`, `account-access` and the mail helpers; 204 `hooks.client.ts` and a logging endpoint; 205 the profile and question views and the ordered-select input; 211 the analytics send policy, consent prompts and privacy texts, a server-side pageview count, and the feedback rate-limit table. | 201 and 205 are both in the Contestant App but on different routes (nominations against profile/questions). 203 waits for 198 (both edit `account-access`); 204 waits for 198 (both edit `hooks.server.ts`); 205 waits for 199 (the ordered-choice `Input`) and 200 (Expander, Tabs). 211 waits for 198 and shares `hooks.server.ts` with 204, whose consent position it must agree with; their plans name the files each owns. 211 and 205 both reach the Contestant App, 211 only its terms-of-use gate. |
| C | 206, 207, 208 | The operator wave (206 also waits for 211's new candidate-facing strings): 206 the candidate flow's text, layout and accessibility fixes; 207 infrastructure, storage caching and the load test on staging; 208 new Admin App routes. No two touch the same area. | 208 is the first of the late admin phases; it reads 199's FIX-05 refresh, not its files. |
| D | 209 | Needs 208's candidate screens and 201's concurrency guarantee. | — |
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
**Plans**: TBD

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
**Plans**: TBD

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
**Plans**: TBD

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
**Plans**: TBD
**UI hint**: yes

### Phase 200: Accessible Component Patterns and Scan Coverage
**Goal**: The shared components candidates use follow their WAI-ARIA patterns and contrast rules, and every candidate state is in the axe scan, so the manual walk in Phase 206 starts from conforming parts.
**Wave**: A
**Depends on**: Nothing
**Requirements**: A11Y-09, A11Y-10, A11Y-11, A11Y-12
**Success Criteria** (what must be TRUE):
  1. Form-control edges on the shaded page measure at least 3:1 against it, in light and dark themes, by a computed-contrast test (A11Y-09).
  2. The prevent-navigation modal and the empty-answer candidate states are in the axe scan and pass (A11Y-10).
  3. The Tabs component has the tablist/tab/tabpanel roles, a roving tabindex, and arrow, Home and End keys, shown by a keyboard test (A11Y-11).
  4. The Expander is a disclosure: a button with `aria-expanded` controlling its region, operable by Enter and Space, shown by a keyboard test (A11Y-12).
**Operator**: none (the manual checks are in Phase 206).
**Plans**: TBD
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
**Plans**: TBD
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
**Plans**: TBD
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
**Plans**: TBD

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
**Plans**: TBD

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
**Plans**: TBD
**UI hint**: yes

### Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility
**Goal**: A Finnish-, Swedish- or English-speaking candidate meets correct text that fits their screen, and the flow meets WCAG 2.1 AA as a person uses it, not only as the axe scan sees it. This is the phase built for the human reviews: the automated work comes first, the operator sessions are batched at its end, and their findings are fixed after them.
**Wave**: C
**Depends on**: Phase 201, Phase 202, Phase 203, Phase 205, Phase 211 (the last phases that add or change candidate-facing strings and surfaces), Phase 200 (conforming components)
**Requirements**: I18N-11, I18N-10, A11Y-08, A11Y-13
**Success Criteria** (what must be TRUE):
  1. Every entry-flow screen and its longest button labels fit 320 px in fi, sv and en without horizontal scroll or clipped text, shown by a browser test per locale (I18N-11).
  2. **Needs the operator** (end of phase): the Contestant App's fi and sv strings are reviewed by native speakers the operator arranges, the corrections are applied, and the review is recorded with its date and scope (I18N-10).
  3. **Needs the operator** (end of phase): the whole candidate entry flow (registration, sign-in, nomination, profile, answers, preview) is walked by keyboard alone and with a screen reader in fi and en, and the walk is recorded; every defect found is fixed and pinned by a test or a scan (A11Y-08).
  4. **Needs the operator** (end of phase, same sitting as the walk): passwords suggested by Chrome, Firefox and Safari (and the operator's password manager) on the set-password view are recorded, and each passes the rule list, or the rule list is changed so that it does, pinned by a test over the recorded shapes (A11Y-13).
**Operator**: one batched block at the end of the phase: native-speaker review (fi, sv), the keyboard and screen-reader walk (fi, en), the browser-suggested password checks. The agent prepares a walk script and a string export beforehand, and fixes the findings after the block.
**Plans**: TBD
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
**Plans**: TBD

### Phase 208: Admin Candidate Management
**Goal**: An administrator handles the candidate support cases of a running election in the Admin App instead of the Supabase dashboard.
**Wave**: C
**Depends on**: Phase 199 (FIX-05: the candidate sees an administrator's change on their next navigation)
**Requirements**: ADMIN-04
**Success Criteria** (what must be TRUE):
  1. An administrator can list the project's candidates, search them by name, and open one.
  2. An administrator can fix a candidate's account data (such as the address) and entity data (such as the name), and the candidate sees the change on their next navigation.
  3. Only a holder of an admin grant on the project reaches these screens, shown by an E2E refusal of a candidate and of another project's admin.
**Operator**: none.
**Plans**: TBD
**UI hint**: yes

### Phase 209: Admin Nomination Review and Party Confirmation
**Goal**: An administrator keeps candidates' self-defined nominations correct, including the parent parties they asked for.
**Wave**: D
**Depends on**: Phase 201 (NOM-09's concurrency guarantee and the bounded write path), Phase 208 (the candidate screens these extend)
**Requirements**: ADMIN-05, ADMIN-06
**Success Criteria** (what must be TRUE):
  1. An administrator sees a queue of the parent parties candidates requested and can confirm or reject each; the candidate's nomination shows the outcome (ADMIN-05).
  2. An administrator can view a candidate's nominations and correct them, and an editor the candidate has open does not overwrite the correction (ADMIN-06).
  3. The admin screens pass the axe scan and their E2E tests are in the full suite.
**Operator**: none.
**Plans**: TBD
**UI hint**: yes

### Phase 210: Launch Runbook
**Goal**: An operator can open, run and close the Contestant App for Nuorten vaalikone 2027 from a written procedure.
**Wave**: E
**Depends on**: Phase 204 (where client errors are read), Phase 207 (the measured limits and the load command), Phase 209 (the admin tools the runbook's support steps use)
**Requirements**: OPS-04
**Success Criteria** (what must be TRUE):
  1. The runbook covers opening the Contestant App, locking answers, re-opening, and an incident (rollback, maintenance page), each step naming its command or setting, and the pre-launch auth checks of todo `2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`.
  2. **Needs the operator** (end of phase, attended session): the rollback and the maintenance page are each exercised once on staging, and a client error is seen in the hosted log.
  3. **Needs the operator** (same session): the pre-launch auth checks are run once against the production project, with dated results.
  4. **Needs the operator**: the operator approves the runbook as the launch procedure.
**Operator**: one attended session at the end of the phase: the staging rehearsal, the production pre-launch checks, the approval.
**Plans**: TBD

### Phase 211: Privacy Compliance — Consent, Pageview and Retention
**Goal**: Analytics and the data the app keeps meet GDPR and the ePrivacy rule (Finnish section 205) as a legal first pass read them in November 2026. Nothing runs in the visitor's browser for analytics before they choose. Each app asks for its own opt-in. A voter's linked answers are treated as special-category personal data, collected only on explicit consent, and the texts say exactly what the running configuration collects. Every address and event the app keeps has a retention period.
**Wave**: B
**Depends on**: Phase 198 (both edit `hooks.server.ts`; the server-side pageview count is added there)
**Requirements**: PRIV-01, PRIV-02, PRIV-03, PRIV-04, PRIV-05, PRIV-06, PRIV-07, PRIV-08, PRIV-09
**Source**: the legal review pasted on 2026-11-30, recorded verbatim in this phase's directory as `211-LEGAL-REVIEW.md`. Its questions are cited as Q1–Q9. **Operator decisions (2026-11-30):** for Q7, accept that linked answers are personal data and collect them on explicit Article 9 consent, with texts generated from the live settings. For Q1–Q3, count pageviews on the server, and send duration-bearing view events only after consent. For Q4–Q5, a separate, unticked opt-in in both the Contestant App and the Admin App.
**Success Criteria** (what must be TRUE):
  1. In gated mode no analytics request leaves the browser before the visitor's choice: the pageview is counted by the server from the page request, with no script-measured duration, no address, no user agent and a timestamp coarsened to a stated granularity. A browser test shows zero relay requests before the choice, and a unit test shows the server-side count's record (PRIV-01).
  2. View events carrying a duration are sent only after consent is granted (or in consent-free mode), shown by a test in each consent state (PRIV-02).
  3. The Contestant App offers a separate, unticked opt-in that is independent of accepting the terms. Accepting the terms without ticking it sends no events. A choice stored under the old opt-out reading is not read as consent (PRIV-03).
  4. The Admin App has its own separate, unticked opt-in and never reads the voter app's or the Contestant App's choice, shown by a test that grants voter consent and observes no Admin App events (PRIV-04).
  5. While the voter app of a project is not open, the voter app sends no analytics and shows no prompt (PRIV-05).
  6. The voter consent prompt asks explicit consent naming political opinions, gives each purpose (research, improving the app) its own choice or names one purpose only, and names the controller, the processor, the retention period and how to withdraw. It contains no claim of anonymity that the configuration contradicts. Its text is built from the live configuration (provider active, consent mode, visit-id mode, survey link on or off, retention period), and a test covers each combination in all seven locales. Agree and refuse are equally prominent (PRIV-06).
  7. A privacy page is linked from every page of the Voter, Contestant and Admin Apps. It states that pageviews are counted while tracking is off, lists what the live configuration collects, the processors and their regions and the transfer basis, and lets the visitor withdraw in one step (PRIV-07).
  8. The analytics retention period is a deployment setting shown in the texts, and the feedback rate-limit addresses expire: a row older than its window is removed, shown by a pgTAP test, in an appended migration (PRIV-08).
  9. **Needs the operator** (end of phase, batched with the wave C review sitting): the PostHog data processing agreement is executed and its retention set to match the setting. The DPIA and the transfer record (PostHog US access, CloudFront edges) are written. No access log records addresses for the relay or page paths, or the log is excluded or truncated (no CloudFront or load-balancer access logging is configured in `infra/` today; ECS task logs are checked). The qualified legal reviewer signs off the texts (PRIV-09).
**Operator**: one review step at the end of the phase (criterion 9).
**Plans**: 13 plans in 8 waves
Plans:
- [x] 211-01-PLAN.md — Retention, controller and processor as deployment settings in the config and projection; fail-closed without refusing start (wave 1)
- [x] 211-02-PLAN.md — Feedback rate-limit addresses expire: trigger delete + appended migration + pgTAP [db] (wave 1)
- [x] 211-03-PLAN.md — Duration-bearing `view` event added to the vocabulary, relay and providers (wave 1)
- [x] 211-04-PLAN.md — Server-side pageview count: hour window, GPC, voter-open lookup, last hook (wave 2)
- [x] 211-05-PLAN.md — Behaviour-free rename of the browser view machinery (wave 2)
- [x] 211-06-PLAN.md — Notice model from the live configuration and its strings in seven locales; overrides refused (wave 2)
- [x] 211-07-PLAN.md — Browser sends nothing before the choice; `view` only after consent; lifecycle gated; E2E rewritten (wave 3)
- [x] 211-08-PLAN.md — Client `pageview` removed from the wire vocabulary and relay (wave 4)
- [x] 211-09-PLAN.md — Per-app consent keys, no inheritance, closed voter app silent, legacy opt-out dropped (wave 4)
- [x] 211-10-PLAN.md — Voter Article 9 prompt, equal prominence, voter privacy page (wave 5)
- [x] 211-11-PLAN.md — Contestant unticked opt-in independent of the terms; Contestant privacy page (wave 6)
- [x] 211-12-PLAN.md — Admin opt-in prompt, Admin privacy page and menu item (wave 7)
- [x] 211-13-PLAN.md — Retire old texts, docs, operator PRIV-09 checklist, phase-end full E2E run gated on Phase 197 (wave 8)
**UI hint**: yes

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
| C | 211 | PostHog DPA and retention, DPIA, transfer record, access-log check, legal reviewer's sign-off of the consent and privacy texts (PRIV-09) | Paperwork, a hosted PostHog setting and a review the operator arranges | End of phase, batched with the 206 review sitting |
| E | 210 | Rollback and maintenance-page rehearsal on staging; client error seen in the hosted log (OPS-04, OPS-03) | Attended AWS/staging session | End of phase |
| E | 210 | Pre-launch auth checks on the production project (OPS-04) | Hosted production project | End of phase, same session |
| E | 210 | Approval of the runbook as the launch procedure (OPS-04) | Approval | End of phase |

The wave C rows fall into two blocks the operator can schedule on the same days: the human-review sitting of Phase 206 and the AWS session(s) of Phase 207.

## Coverage

Every requirement of `REQUIREMENTS.md` is mapped to exactly one phase: 48 of 48.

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
| 209 | D | ADMIN-05, ADMIN-06 | 2 |
| 210 | E | OPS-04 | 1 |
| 211 | B | PRIV-01, PRIV-02, PRIV-03, PRIV-04, PRIV-05, PRIV-06, PRIV-07, PRIV-08, PRIV-09 | 9 |
| Total | | | 48 |

Placement notes: FIX-04 sits with I18N-12 because both are the candidate's mail. PERF-04 sits with the load test rather than with PERF-02/03 because its proof is a Terraform apply and a staging measurement, which batch into the same operator session as the load runs; it still precedes LOAD-05 inside the phase, as the operator's ordering asks. A11Y-10 (scan coverage, automated) moved to Phase 200 and A11Y-13 (real browsers, manual) to Phase 206, so the accessibility work splits into an automated wave-A phase and the operator's sitting.

## Progress

| Phase | Wave | Plans Complete | Status | Completed |
|-------|------|----------------|--------|-----------|
| 196. Prerequisites Verified | A | 0/0 | Not started | - |
| 197. Slow First Route Load Fixed | A | 0/0 | Not started | - |
| 198. Account Lookups and Session Round Trip | A | 0/0 | Not started | - |
| 199. Correctness Fixes | A | 0/0 | Not started | - |
| 200. Accessible Component Patterns and Scan Coverage | A | 0/0 | Not started | - |
| 201. Nomination Editor Integrity | B | 0/0 | Not started | - |
| 202. Finnish Default Locale from One Source | B | 0/0 | Not started | - |
| 203. Candidate Mail in the Candidate's Language and the Instance's Brand | B | 0/0 | Not started | - |
| 204. Client Error Reporting | B | 0/0 | Not started | - |
| 205. Candidate Editing Experience | B | 0/0 | Not started | - |
| 206. Candidate Flow Sign-off — Language, Fit and Accessibility | C | 0/0 | Not started | - |
| 207. Portrait Caching and Election-Scale Load | C | 0/0 | Not started | - |
| 208. Admin Candidate Management | C | 0/0 | Not started | - |
| 209. Admin Nomination Review and Party Confirmation | D | 0/0 | Not started | - |
| 210. Launch Runbook | E | 0/0 | Not started | - |
| 211. Privacy Compliance — Consent, Pageview and Retention | B | 13/13 | Plans complete; full run green (211-13-full, 762/762); close waits on Phase 197 (standing rule) and PRIV-09 operator checklist | - |
