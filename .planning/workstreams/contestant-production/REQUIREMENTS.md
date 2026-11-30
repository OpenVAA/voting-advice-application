# Requirements: v2.18 Contestant App — Production Readiness for Nuorten vaalikone 2027

**Workstream:** `contestant-production` · **Defined:** 2026-11-28 · **Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Milestone goal:** the Contestant App is ready for the Nuorten vaalikone 2027 deployment (`OpenVAA/deploy-nuortenvaalikone`): candidates of the 2027 parliamentary election register themselves with Idura bank ID, define their own nomination (one constituency, a parent party from the imported parties), and fill in their profile and answers in fi, sv or en.

**Deployment shape (operator, 2026-11-28):** candidates only; self-registration by bank ID, never combined with a bulk import of candidates; candidates edit their own nominations; elections, constituencies, parties and questions come by bulk import; locales fi, sv, en with Finnish as the default. The identity-provider integration itself (Idura) is handled outside this milestone.

Each requirement names the pending todo(s) it discharges in `.planning/todos/pending/`.

## v1 Requirements

### Prerequisites

- [ ] **OPS-01**: The deployment runs on Supabase publishable and secret keys: v2.17 Phase 189.1.2 is executed and verified in the `deployment` workstream before this milestone's first deploy-facing phase (`189.1.2` in `.planning/workstreams/deployment/ROADMAP.md`)
- [ ] **OPS-02**: The record matches the tree: v2.16 Phases 178 and 179 (executed and verified) are ticked in `.planning/ROADMAP.md`, so no v2.16 work is open that this milestone depends on

### Correctness (FIX)

- [ ] **FIX-04**: A candidate's preferred locale is stored with their account, and mail sent to them by the Admin App or `send-email` uses that locale (`2026-11-28-persist-contestant-preferred-locale.md`)
- [ ] **FIX-05**: After an administrator changes a candidate's entity or nomination, the candidate's home, menu and task state show the change on their next navigation, without signing out (`2026-10-09-176-browser-keeps-a-stale-entity-after-an-administrators-change.md`)
- [ ] **FIX-06**: A candidate can open and save an ordered multiple-choice question with no answer without an unhandled error (`2026-10-11-177-unhandled-typeerror-in-input-on-an-ordered-multiple-choice-with-no-value.md`)
- [ ] **FIX-07**: A profile with a multiple-text info question fits a 320 px viewport without horizontal scrolling (`2026-10-09-175-multiple-text-row-overflows-a-320px-profile-by-8px.md`)
- [ ] **FIX-08**: The navigation drawer closes on Escape and returns focus to its opener (`2026-10-06-173-nav-drawer-does-not-close-on-escape.md`)
- [ ] **FIX-09**: A voter sees every link of a candidate's link-list answer as its own link (`2026-11-28-infoanswer-link-list-renders-whole-answer.md`)
- [ ] **FIX-10**: No user-facing string renders the word "undefined" or a raw `{placeholder}` when a translation parameter is missing (`2026-11-28-translation-missing-params-empty.md`)

### Nomination editor (NOM)

- [ ] **NOM-09**: A candidate's save in the nomination editor never deletes or overwrites a nomination an administrator added or changed while the editor was open; the candidate is told and shown the current state (`2026-10-11-177-a-save-built-on-nominations-an-administrator-changed.md`)
- [ ] **NOM-10**: The nomination write path bounds its arguments and holds the parent and constituency to the project's elections; each refusal is covered by a pgTAP test (`2026-10-11-177-nomination-write-path-checks-the-database-does-not-make.md`)
- [ ] **NOM-11**: The nomination editor and nominations-view states that only component cases hold are reached by a browser test or an axe scan (`2026-10-11-177-states-held-by-component-cases-and-seen-in-no-browser.md`, `2026-10-11-177-reads-the-ui-contract-leaves-to-a-person.md`)
- [ ] **NOM-12**: `nominationsEditable` is a required input of the task state, passed explicitly by every caller (`2026-11-28-make-nominationseditable-required-in-taskstateinput.md`)

### Scale and performance (PERF)

- [ ] **PERF-02**: Account lookups an identity-provider sign-in and an account-access link request make use an index rather than a scan of `auth.users` (`2026-11-15-invitation-link-request-sequential-scan.md`; the unindexed `identity_match_value` noted when `2026-10-21-179-identity-lookup-pages-every-auth-user.md` was closed)
- [ ] **PERF-03**: A protected Contestant App page load makes one `getUser()` round trip, not two (`2026-10-02-writer-second-getuser-round-trip.md`)
- [ ] **PERF-04**: Candidate portraits are served with cache headers (or through the CDN) so a results page of hundreds of candidates does not refetch them (`2026-11-19-check-whether-candidate-and-party-images-can-be-cached-or-served-via-a-cdn.md`)
- [ ] **PERF-05**: The intermittent slow first route load that turns full E2E runs red has a named root cause and a fix shown by a negative control (`2026-11-01-e2e-intermittent-slow-first-route-load.md`)

### Load and capacity (LOAD)

- [ ] **LOAD-05**: A load test drives the candidate sign-in, profile save and answer save at election scale (several thousand candidates, a launch-day burst) against a staging copy, and its measured limits are recorded with the stack's configuration
- [ ] **LOAD-06**: Any limit the load test finds below the expected peak is raised or mitigated, and the test re-run shows the peak served

### Localization (I18N)

- [ ] **I18N-08**: A Finnish-default instance serves Finnish at unprefixed URLs and Swedish and English under their prefixes (`2026-05-30-paraglide-baselocale-vs-runtime-default-divergence.md`)
- [ ] **I18N-09**: The project's default locale has one source, `projects.default_locale`, read by every place that needs a default (`2026-10-09-175-three-unconnected-default-locales.md`)
- [ ] **I18N-10**: The Contestant App's fi and sv strings are reviewed by native speakers and corrected (`2026-10-05-native-speaker-review-contestant-app-names.md`, with the sv parts of `2026-11-11-179-1-da-sv-strings-native-reader.md`)
- [ ] **I18N-11**: The entry flow's strings and long button labels fit 320 px in fi, sv and en (`2026-10-16-178-entry-flow-strings-at-320-px-in-six-locales.md`)
- [ ] **I18N-12**: Account-access mails carry the project's app name and translation overrides (`2026-11-28-account-access-mails-use-project-customisation.md`)

### Accessibility sign-off (A11Y)

- [ ] **A11Y-08**: The whole candidate entry flow is walked by keyboard alone and with a screen reader, in fi and en, and every defect found is fixed (`2026-10-16-178-the-entry-flow-by-keyboard-and-with-a-screen-reader.md`)
- [ ] **A11Y-09**: Form-control edges on the shaded page meet 3:1 contrast (`2026-10-16-178-control-edge-contrast-on-the-shaded-page.md`)
- [ ] **A11Y-10**: The prevent-navigation modal and the empty-answer states are covered by the axe scan (`2026-08-27-147-prevent-navigation-modal-unscanned.md`, `2026-08-27-147-empty-answer-candidate-states-unscanned.md`)
- [ ] **A11Y-11**: The Tabs component follows the APG tabs pattern (roles, roving tabindex, arrow keys) (`2026-11-28-tabs-component-apg-keyboard-pattern.md`)
- [ ] **A11Y-12**: The Expander follows the disclosure pattern (`2026-11-28-expander-disclosure-pattern-refactor.md`)
- [ ] **A11Y-13**: A password a major browser suggests on the set-password view passes the rule list (`2026-10-16-178-browser-suggested-passwords-against-the-rule-list.md`)

### Candidate experience (UX)

- [ ] **UX-01**: A candidate sees info questions grouped by their categories (`2026-11-28-contestant-info-question-categories.md`)
- [ ] **UX-02**: A candidate's long text answer is saved as they type, without losing input on navigation (`2026-11-28-input-textarea-autosave-and-date-formats.md`)
- [ ] **UX-03**: A candidate can answer all opinion questions in one view (`contestant-questions-bulk-opinion-editing.md`)
- [ ] **UX-04**: A candidate can reorder the values of an ordered multiple-choice answer after choosing them (`2026-11-28-reorder-ordered-select-multiple-values.md`)

### Operations and launch (OPS)

- [ ] **OPS-03**: Client-side runtime errors in the Contestant and Voter Apps reach the server's log with the build id and route, with no personal data (`2026-11-28-client-runtime-error-reporting.md`)
- [ ] **OPS-04**: An operator runbook covers opening the Contestant App, locking answers, re-opening, an incident (rollback, maintenance page) and the pre-launch checks on the production project (`2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`)

### Admin tools (ADMIN), late phases

- [ ] **ADMIN-04**: An administrator can list, search and open the project's candidates in the Admin App, and fix a candidate's account and entity data (the candidate part of `2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md`)
- [ ] **ADMIN-05**: An administrator can review and confirm or reject the parent parties candidates requested for their nominations (section 4.9 merged into the same todo)
- [ ] **ADMIN-06**: An administrator can view and correct a candidate's nominations in the Admin App

### Privacy compliance (PRIV), added 2026-11-30 from a legal first pass

- [x] **PRIV-01**: In gated mode no analytics script sends anything before the visitor's choice; the pageview is counted by the server from the page request, without duration, address or user agent and with a coarsened timestamp (Q1–Q3)
- [x] **PRIV-02**: View events carrying a duration are sent only after consent is granted, or in consent-free mode (Q1)
- [x] **PRIV-03**: The Contestant App asks a separate, unticked opt-in independent of the terms of use, and an old opt-out choice is not read as consent (Q4)
- [x] **PRIV-04**: The Admin App asks its own separate, unticked opt-in and never inherits another app's choice (Q5)
- [x] **PRIV-05**: A project whose voter app is not open sends no voter-app analytics and shows no prompt (Q6)
- [x] **PRIV-06**: The voter prompt is explicit Article 9 consent for one research purpose (operator answer A2, 2026-11-30), the controller, processor, retention and withdrawal named, agree and refuse equally prominent, and its text built from the live configuration (Q7, Q8)
- [x] **PRIV-07**: A privacy page linked from every page of all three apps describes the live configuration, the pageview count when tracking is off, the processors and transfers, and offers one-step withdrawal (Q3, Q8, Q9)
- [x] **PRIV-08**: The analytics retention period is a deployment setting shown in the texts, and the feedback rate-limit addresses expire (Q9, Breyer)
- [ ] **PRIV-09**: The operator executes the PostHog DPA and sets its retention, writes the DPIA and transfer record, confirms no access log keeps addresses for analytics or page paths, and has the texts signed off by a qualified reviewer (Q2, Q9)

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
| OPS-01 | Phase 196 | Pending |
| OPS-02 | Phase 196 | Pending |
| FIX-04 | Phase 203 | Pending |
| FIX-05 | Phase 199 | Pending |
| FIX-06 | Phase 199 | Pending |
| FIX-07 | Phase 199 | Pending |
| FIX-08 | Phase 199 | Pending |
| FIX-09 | Phase 199 | Pending |
| FIX-10 | Phase 199 | Pending |
| NOM-09 | Phase 201 | Pending |
| NOM-10 | Phase 201 | Pending |
| NOM-11 | Phase 201 | Pending |
| NOM-12 | Phase 201 | Pending |
| PERF-02 | Phase 198 | Pending |
| PERF-03 | Phase 198 | Pending |
| PERF-04 | Phase 207 | Pending |
| PERF-05 | Phase 197 | Pending |
| LOAD-05 | Phase 207 | Pending |
| LOAD-06 | Phase 207 | Pending |
| I18N-08 | Phase 202 | Pending |
| I18N-09 | Phase 202 | Pending |
| I18N-10 | Phase 206 | Pending |
| I18N-11 | Phase 206 | Pending |
| I18N-12 | Phase 203 | Pending |
| A11Y-08 | Phase 206 | Pending |
| A11Y-09 | Phase 200 | Pending |
| A11Y-10 | Phase 200 | Pending |
| A11Y-11 | Phase 200 | Pending |
| A11Y-12 | Phase 200 | Pending |
| A11Y-13 | Phase 206 | Pending |
| UX-01 | Phase 205 | Pending |
| UX-02 | Phase 205 | Pending |
| UX-03 | Phase 205 | Pending |
| UX-04 | Phase 205 | Pending |
| OPS-03 | Phase 204 | Pending |
| OPS-04 | Phase 210 | Pending |
| ADMIN-04 | Phase 208 | Pending |
| ADMIN-05 | Phase 209 | Pending |
| ADMIN-06 | Phase 209 | Pending |
| PRIV-01 | Phase 211 | Complete |
| PRIV-02 | Phase 211 | Complete |
| PRIV-03 | Phase 211 | Complete |
| PRIV-04 | Phase 211 | Complete |
| PRIV-05 | Phase 211 | Complete |
| PRIV-06 | Phase 211 | Complete |
| PRIV-07 | Phase 211 | Complete |
| PRIV-08 | Phase 211 | Complete |
| PRIV-09 | Phase 211 | Pending |

**Coverage:** 48 v1 requirements, 48 mapped, 0 unmapped (roadmap of 2026-11-28, Phases 196–210; PRIV-01..09 and Phase 211 added 2026-11-30).
