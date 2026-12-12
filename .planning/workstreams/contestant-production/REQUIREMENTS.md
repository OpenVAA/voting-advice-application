# Requirements: v2.18 Contestant App — Production Readiness for Nuorten vaalikone 2027

**Workstream:** `contestant-production` · **Defined:** 2026-11-28 · **Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Milestone goal:** the Contestant App is ready for the Nuorten vaalikone 2027 deployment (`OpenVAA/deploy-nuortenvaalikone`): candidates of the 2027 parliamentary election register themselves with Idura bank ID, define their own nomination (one constituency, a parent party from the imported parties), and fill in their profile and answers in fi, sv or en.

**Deployment shape (operator, 2026-11-28):** candidates only; self-registration by bank ID, never combined with a bulk import of candidates; candidates edit their own nominations; elections, constituencies, parties and questions come by bulk import; locales fi, sv, en with Finnish as the default. The identity-provider integration itself (Idura) is handled outside this milestone.

Each requirement names the pending todo(s) it discharges in `.planning/todos/pending/`.

## v1 Requirements

### Prerequisites

- [x] **OPS-01**: The deployment runs on Supabase publishable and secret keys: v2.17 Phase 189.1.2 is executed and verified in the `deployment` workstream before this milestone's first deploy-facing phase (`189.1.2` in `.planning/workstreams/deployment/ROADMAP.md`)
- [x] **OPS-02**: The record matches the tree: v2.16 Phases 178 and 179 (executed and verified) are ticked in `.planning/ROADMAP.md`, so no v2.16 work is open that this milestone depends on

### Correctness (FIX)

- [x] **FIX-04**: A candidate's preferred locale is stored with their account, and mail sent to them by the Admin App or `send-email` uses that locale (`2026-11-28-persist-contestant-preferred-locale.md`)
- [x] **FIX-05**: After an administrator changes a candidate's entity or nomination, the candidate's home, menu and task state show the change on their next navigation, without signing out (`2026-10-09-176-browser-keeps-a-stale-entity-after-an-administrators-change.md`)
- [x] **FIX-06**: A candidate can open and save an ordered multiple-choice question with no answer without an unhandled error (`2026-10-11-177-unhandled-typeerror-in-input-on-an-ordered-multiple-choice-with-no-value.md`)
- [x] **FIX-07**: A profile with a multiple-text info question fits a 320 px viewport without horizontal scrolling (`2026-10-09-175-multiple-text-row-overflows-a-320px-profile-by-8px.md`)
- [x] **FIX-08**: The navigation drawer closes on Escape and returns focus to its opener (`2026-10-06-173-nav-drawer-does-not-close-on-escape.md`)
- [x] **FIX-09**: A voter sees every link of a candidate's link-list answer as its own link (`2026-11-28-infoanswer-link-list-renders-whole-answer.md`)
- [x] **FIX-10**: No user-facing string renders the word "undefined" or a raw `{placeholder}` when a translation parameter is missing (`2026-11-28-translation-missing-params-empty.md`)

### Nomination editor (NOM)

- [x] **NOM-09**: A candidate's save in the nomination editor never deletes or overwrites a nomination an administrator added or changed while the editor was open; the candidate is told and shown the current state (`2026-10-11-177-a-save-built-on-nominations-an-administrator-changed.md`)
- [x] **NOM-10**: The nomination write path bounds its arguments and holds the parent and constituency to the project's elections; each refusal is covered by a pgTAP test (`2026-10-11-177-nomination-write-path-checks-the-database-does-not-make.md`)
- [x] **NOM-11**: The nomination editor and nominations-view states that only component cases hold are reached by a browser test or an axe scan (`2026-10-11-177-states-held-by-component-cases-and-seen-in-no-browser.md`, `2026-10-11-177-reads-the-ui-contract-leaves-to-a-person.md`)
- [x] **NOM-12**: `nominationsEditable` is a required input of the task state, passed explicitly by every caller (`2026-11-28-make-nominationseditable-required-in-taskstateinput.md`)

### Scale and performance (PERF)

- [x] **PERF-02**: Account lookups an identity-provider sign-in and an account-access link request make use an index rather than a scan of `auth.users` (`2026-11-15-invitation-link-request-sequential-scan.md`; the unindexed `identity_match_value` noted when `2026-10-21-179-identity-lookup-pages-every-auth-user.md` was closed)
- [x] **PERF-03**: A protected Contestant App page load makes one `getUser()` round trip, not two (`2026-10-02-writer-second-getuser-round-trip.md`)
- [x] **PERF-04**: Candidate portraits are served with cache headers (or through the CDN) so a results page of hundreds of candidates does not refetch them (`2026-11-19-check-whether-candidate-and-party-images-can-be-cached-or-served-via-a-cdn.md`)
- [x] **PERF-05**: The intermittent slow first route load that turns full E2E runs red has a named root cause and a fix shown by a negative control (`2026-11-01-e2e-intermittent-slow-first-route-load.md`) — closed on evidence (operator decision 2026-11-29): criterion 1 closed as not reproducible at 3 workers, criterion 2 (negative control) waived, no fix made; three consecutive green full runs and no timeout or retry as the fix

### Load and capacity (LOAD)

- [x] **LOAD-05**: A load test drives the candidate sign-in, profile save and answer save at election scale (several thousand candidates, a launch-day burst) against a staging copy, and its measured limits are recorded with the stack's configuration
- [x] **LOAD-06**: Any limit the load test finds below the expected peak is raised or mitigated, and the test re-run shows the peak served

### Localization (I18N)

- [x] **I18N-08**: A Finnish-default instance serves Finnish at unprefixed URLs and Swedish and English under their prefixes (`2026-05-30-paraglide-baselocale-vs-runtime-default-divergence.md`)
- [x] **I18N-09**: The project's default locale has one source, `projects.default_locale`, read by every place that needs a default (`2026-10-09-175-three-unconnected-default-locales.md`)
- [ ] **I18N-10**: The Contestant App's fi and sv strings are reviewed by native speakers and corrected (`2026-10-05-native-speaker-review-contestant-app-names.md`, with the sv parts of `2026-11-11-179-1-da-sv-strings-native-reader.md`)
  - Waived (OD-206-10-2): fi and sv reviewed by native speakers on the export at `18be0dbeb`; no text changes returned, so none applied. Not shown: the reviewers' roles (not recorded). da/et/fr/lb out of scope (D-71).
- [x] **I18N-11**: The entry flow's strings and long button labels fit 320 px in fi, sv and en (`2026-10-16-178-entry-flow-strings-at-320-px-in-six-locales.md`)
  - Complete: 320 px fit in fi, sv and en pinned by `contestant-entry-phone` (+39) and `contestant-identity-provider` (+4), green in `206-full`.
- [x] **I18N-12**: Account-access mails carry the project's app name and translation overrides (`2026-11-28-account-access-mails-use-project-customisation.md`)

### Accessibility sign-off (A11Y)

- [x] **A11Y-08**: The whole candidate entry flow is walked by keyboard alone and with a screen reader, in fi and en, and every defect found is fixed (`2026-10-16-178-the-entry-flow-by-keyboard-and-with-a-screen-reader.md`)
  - Complete (C.16–C.19 carried to 207-09): walked 2026-12-08 in fi and en, keyboard and screen reader, 46 of 49 flow rows pass (`206-WALK.md`; rows 5.3, 5.5 and 11.5 skipped with the password part, OD-206-10-1, re-marked 2026-12-12); the one defect (F-01) fixed and pinned (206-12). Not shown: the readers, browsers and versions (not recorded); the staging rows C.16–C.19, carried to 207-09.
- [x] **A11Y-09**: Form-control edges on the shaded page meet 3:1 contrast (`2026-10-16-178-control-edge-contrast-on-the-shaded-page.md`)
- [x] **A11Y-10**: The logout modal's unsaved-changes state, reached over a dirty profile, a dirty question and the dirty nomination-details editor (the three routes that raise the navigation guard), and the empty-answer candidate states are covered by the axe scan; the native `window.confirm` that PreventNavigation raises is a stated limit no axe scan can reach, covered by the behaviour tests (amended 2026-11-28 by operator ruling: the prevent-navigation prompt is a native confirm) (`2026-08-27-147-prevent-navigation-modal-unscanned.md`, `2026-08-27-147-empty-answer-candidate-states-unscanned.md`)
- [x] **A11Y-11**: The Tabs component follows the APG tabs pattern (roles, roving tabindex, arrow keys) (`2026-11-28-tabs-component-apg-keyboard-pattern.md`)
- [x] **A11Y-12**: The Expander follows the disclosure pattern (`2026-11-28-expander-disclosure-pattern-refactor.md`)
- [ ] **A11Y-13**: A password a major browser suggests on the set-password view passes the rule list (`2026-10-16-178-browser-suggested-passwords-against-the-rule-list.md`)
  - Waived (OD-206-10-1): no browser shape was recorded (`SITTING` null, `RECORDED_SHAPES` empty). The rule list asks only for length, and not the address, since `011be2a88`, and the publicly described suggestion shapes (`PUBLIC_DESCRIBED_SHAPES`) pass in the unit tests. Not shown: a recorded browser suggestion passing.

### Candidate experience (UX)

- [x] **UX-01**: A candidate sees info questions grouped by their categories (`2026-11-28-contestant-info-question-categories.md`)
- [x] **UX-02**: A candidate's long text answer is saved as they type, without losing input on navigation (`2026-11-28-input-textarea-autosave-and-date-formats.md`)
- [x] **UX-03**: A candidate can answer all opinion questions in one view (`contestant-questions-bulk-opinion-editing.md`)
- [x] **UX-04**: A candidate can reorder the values of an ordered multiple-choice answer after choosing them (`2026-11-28-reorder-ordered-select-multiple-values.md`)

### Operations and launch (OPS)

- [x] **OPS-03**: Client-side runtime errors in the Contestant and Voter Apps reach the server's log with the build id and route, with no personal data (`2026-11-28-client-runtime-error-reporting.md`)
- [x] **OPS-04**: An operator runbook covers opening the Contestant App, locking answers, re-opening, an incident (rollback, maintenance page) and the pre-launch checks on the production project (`2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`)

### Admin tools (ADMIN), late phases

- [x] **ADMIN-04**: An administrator can list, search and open the project's contestants (candidates and parties) in the Admin App, and fix a contestant's account and entity data (the contestant part of `2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md`)
- [x] **ADMIN-05**: An administrator can review and confirm or reject the parent parties candidates requested for their nominations (section 4.9 merged into the same todo)
- [x] **ADMIN-06**: An administrator can view and correct a candidate's nominations in the Admin App
- [x] **ADMIN-07**: An administrator can open the Contestant App's editing screens for a chosen contestant (act-as) under their own admin grant, without a session for the contestant's account, with writes version-guarded and audit-logged (GitHub #211; split from ADMIN-04 on 2026-12-02)
- [x] **ADMIN-08**: A contestant (any type) can request a change to their name from the profile, and an administrator approves or rejects it from the Admin App's Pending tasks queue; the contestant sees and is mailed the outcome (added by the operator at the Phase 209 discussion, 2026-12-04)

## Future Requirements

- Election rounds across the app (`2026-10-11-177-election-round-conformity-across-the-app.md`): a parliamentary election has one round
- Organization editing, the nomination cap and constituency-selector search (`2026-10-11-177-cap-of-ten-counts-an-editors-own-nominations.md`, `2026-11-28-constituency-selector-search-and-select-all.md`): candidates only in this deployment
- The rest of the Admin UI first update (questions and categories editor, settings editor)
- The da, et, fr, lb native-speaker reviews

## Out of Scope

- The Idura integration, identity-provider registration and account linking: handled outside this milestone (operator, 2026-11-28)
- Signicat signed requests or PAR: the deployment uses Idura
- Invitation and code registration fixes: the deployment uses bank ID self-registration only
- LLM, plugin and new question-type features

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| OPS-01 | Phase 196 | Complete |
| OPS-02 | Phase 196 | Complete |
| FIX-04 | Phase 203 | Complete |
| FIX-05 | Phase 199 | Complete |
| FIX-06 | Phase 199 | Complete |
| FIX-07 | Phase 199 | Complete |
| FIX-08 | Phase 199 | Complete |
| FIX-09 | Phase 199 | Complete |
| FIX-10 | Phase 199 | Complete |
| NOM-09 | Phase 201 | Complete |
| NOM-10 | Phase 201 | Complete |
| NOM-11 | Phase 201 | Complete |
| NOM-12 | Phase 201 | Complete |
| PERF-02 | Phase 198 | Complete |
| PERF-03 | Phase 198 | Complete |
| PERF-04 | Phase 207 | Complete (207-09 session 1, 2026-12-09: `CDN_STATUS_P2=HIT:50`, new upload `max-age=31536000, immutable`, 1,816,349 B a voter journey against 30,277,970 B) |
| PERF-05 | Phase 197 | Complete (closed on evidence, operator decision 2026-11-29) |
| LOAD-05 | Phase 207 | Complete (207-09 session 1, 2026-12-09: 25 sessions a minute on the staging copy, with the D-85 configuration, `evidence/207-09-session-1.md`) |
| LOAD-06 | Phase 207 | Complete (session 2: PEAK_MET=yes figure=75 peak=50; rate_limit_token_refresh 600 applied through the staging Supabase root and read back; 207-12, 2026-12-09, `evidence/207-12-session-2.md`) |
| I18N-08 | Phase 202 | Complete |
| I18N-09 | Phase 202 | Complete |
| I18N-10 | Phase 206 | Waived (OD-206-10-2) |
| I18N-11 | Phase 206 | Complete |
| I18N-12 | Phase 203 | Complete |
| A11Y-08 | Phase 206 | Complete with override (C.16–C.19 deferred to v2.19 by the operator, 2026-12-12; pending todos 2026-12-09-a11y-08-c16 to c19) |
| A11Y-09 | Phase 200 | Complete |
| A11Y-10 | Phase 200 | Complete (as amended 2026-11-28) |
| A11Y-11 | Phase 200 | Complete |
| A11Y-12 | Phase 200 | Complete |
| A11Y-13 | Phase 206 | Waived (OD-206-10-1) |
| UX-01 | Phase 205 | Complete |
| UX-02 | Phase 205 | Complete |
| UX-03 | Phase 205 | Complete |
| UX-04 | Phase 205 | Complete |
| OPS-03 | Phase 204 | Complete |
| OPS-04 | Phase 210 | Complete (2026-12-11: SC1 to SC4 evidenced in phases/210-launch-runbook/evidence/210-session.md; SC2's PostHog half PH_EXCEPTION_EVENTS=1 read 2026-12-11; the corrected runbook re-approved 2026-12-11) |
| ADMIN-04 | Phase 208 | Complete |
| ADMIN-05 | Phase 209 | Complete |
| ADMIN-06 | Phase 209 | Complete |
| ADMIN-07 | Phase 208.1 | Complete |
| ADMIN-08 | Phase 209 | Complete |

**Coverage:** 41 v1 requirements, 41 mapped, 0 unmapped (roadmap of 2026-11-28, Phases 196–210; ADMIN-07 and Phase 208.1 added 2026-12-02; ADMIN-08 added to Phase 209 on 2026-12-04). Complete 2026-11-29: 13 of 39 (PERF-02, PERF-03, PERF-05, FIX-05..FIX-10, A11Y-09..A11Y-12).
