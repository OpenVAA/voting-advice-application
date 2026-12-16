# Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

A Finnish-, Swedish- or English-speaking candidate meets correct text that fits their screen, and the candidate flow meets WCAG 2.1 AA as a person uses it. The agent work comes first: 320 px fit tests and fixes, the string export for native review, the walk script and the password check harness. The operator's sittings are batched at the end: the native review, the keyboard and screen-reader walk, and the browser-suggested passwords. The findings are fixed after them. Requirements: I18N-11, I18N-10, A11Y-08, A11Y-13. The ROADMAP's "Carried from" lists for Phases 200, 201, 178 and 179 are in scope.

</domain>

<decisions>
## Implementation Decisions

The operator chose not to discuss any area ("none", 2026-12-05). Every decision below is the agent's default, made conservatively, and the planner may refine it within its intent.

### Native review handoff (I18N-10)
- **D-71: scope.**
  - **In:** every fi and sv string the Contestant App renders. That is the `contestantApp.*` catalogues, `dynamic.json`, and the shared catalogues the candidate flow shows (components, common, the auth confirm page and the mails).
  - **Also in:** the sv part of `2026-11-11-179-1-da-sv-strings-native-reader.md`, as I18N-10 names it.
  - **Also in:** the fi and sv drafts that Phases 208, 208.1 and 209 wrote into the `adminApp.*` catalogues, which their decision logs assigned to "Phase 206's native-review list".
  - **Out:** the da part of the 179.1 todo, and the da, et, fr and lb parts of `2026-10-05-native-speaker-review-contestant-app-names.md`. They stay open in those todos.
- **D-72: what the reviewers get.** One sheet per locale (fi, sv).
  - **Each row:** the key, the en source, the current text, where it is shown (route or screen) and a "corrected" column. Where length matters, the row also says the width limit.
  - **Screenshots:** of each entry-flow screen in fi and sv at phone width, so strings can be read in context.
  - **Return path:** the reviewers fill the "corrected" column, and the agent applies it with a script. The script changes text only, and never renames or removes a key.
  - **Record:** the review is recorded with its date, its scope and the reviewers' roles.

### 320 px fit (I18N-11)
- **D-73: scope.** fi, sv and en, as the requirement says; da, et, fr and lb are out (they wait for their own native review). The browser tests measure every screen:
  - the entry-flow screens in success criterion 3: registration, sign-in, nomination, profile, answers and preview;
  - the 178 todo's screens: login, sign-in, registration with each option open, address-for-code, code sign-in, email sent with a long address, forgot-password, set-password and reset;
  - the long buttons: "I have not set a password yet", "Use another email address", and the invalid set-password button's sentence.

  The tests extend `contestant-entry-phone` to the three locales and check for no horizontal scroll and no clipped text.
- **D-74: fix policy.** Fix the layout first: buttons wrap their text, with no clipping. Shorten a string only when wrapping cannot work. Any shortened fi or sv string is marked in the review sheet so the native reviewer sees it.

### The walk sitting (A11Y-08, A11Y-13)
- **D-75: what the agent prepares.** One walk script, a markdown checklist ordered by the flow so one sitting covers everything.
  - **Each row** has the step, what should happen, pass/fail and a note.
  - **Coverage:** success criterion 3's flow in fi and en, keyboard-only and with a screen reader. The script also includes every carried row: Phase 200's edge sign-off and PreventNavigation `confirm`, Phase 201's rows 4–11, and the 178/179 items (CI1/CI2, the 65 s resend, the confirm page, a passwordless project-scope user).
  - **Rulings:** the open rulings (Phase 201's `role="status"` row 8, and whether a `Button` with an `href` is announced as a button) are written as explicit questions with the agent's recommended answer.
- **D-76: screen readers.**
  - **Required:** VoiceOver with Safari, which carried row 9 needs.
  - **If the operator has Windows:** NVDA with Firefox, otherwise not.
  - **Record:** the reader, browser and their versions.
- **D-77: browser-suggested passwords.**
  - **What is recorded:** in Chrome, Firefox, Safari and the operator's password manager, on both set-password and reset, the shape of each suggestion (length and character classes, never the password).
  - **The test:** before the sitting, the agent builds a unit test that runs recorded shapes through `passwordValidation.ts`. The sitting fills it in.
  - **If a shape fails:** the fix is decided at findings time. The agent's recommendation is to relax the rule list by length (a long suggestion passes without the character-class rules) rather than ask the browser for something else. This is not locked.
- **D-78: visual baselines.** Before the sitting, the agent regenerates the stale opt-in `visual-regression` baselines carried from Phase 200, so the operator signs off against current images.

### After the sitting
- **D-79: order of plans.**
  1. **Agent plans** first: fit tests and fixes, the review export, the walk script, the password harness and the baselines.
  2. **One checkpoint plan** (`autonomous: false`) for the operator's block. It records the findings in a findings file in the phase directory, and applies the returned review sheets.
  3. **Fix round:** the fixes are planned afterwards as a gap-closure round (`/gsd-plan-phase 206 --gaps`), because their content is unknown until the sitting. Each fix is pinned by a test or a scan, as success criterion 3 requires.
- **The phase closes** after the fix round's full-suite run.

### Claude's Discretion
- File formats (CSV vs XLSX for the sheets, screenshot sizes), the script and test file names, and how plans are split within the order above.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 206 — goal, success criteria, operator block, and the "Carried from Phase 200 / 201 / v2.16 178–179" lists
- `.planning/workstreams/contestant-production/REQUIREMENTS.md` — I18N-10, I18N-11, A11Y-08, A11Y-13
- `.planning/v2.16-OPERATOR-DECISIONS-2026-11-30.md` — the ruling that carried 178/179 items here

### Todos resolved by this phase
- `.planning/todos/pending/2026-10-05-native-speaker-review-contestant-app-names.md`
- `.planning/todos/pending/2026-11-11-179-1-da-sv-strings-native-reader.md` (sv part)
- `.planning/todos/pending/2026-10-16-178-entry-flow-strings-at-320-px-in-six-locales.md`
- `.planning/todos/pending/2026-10-16-178-the-entry-flow-by-keyboard-and-with-a-screen-reader.md`
- `.planning/todos/pending/2026-10-16-178-browser-suggested-passwords-against-the-rule-list.md`

### Carried rows
- Phase 200's 200-04 SUMMARY § "Carried to Phase 206's manual sitting"
- Phase 201's 201-06 SUMMARY § "Carried to Phase 206" and its evidence
- The decision logs of 208, 208.1 and 209 (`209-OPERATOR-DECISIONS.md`) — the fi/sv drafts listed for this review

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `tests/tests/specs/contestant/contestant-entry-phone.spec.ts`: measures entry screens for overflow at 320 and 390 px in en only; extend it to fi and sv.
- `tests/tests/specs/contestant/contestant-entry-scan.spec.ts`: the axe scans of the entry screens in both themes.
- `tests/tests/specs/visual/visual-regression.spec.ts` and `tests/scripts/visual-container.sh`: the opt-in visual baselines.
- `apps/frontend/src/lib/components/passwordSetter/PasswordSetter.svelte`: states `passwordrules`.
- `apps/frontend/src/lib/utils/password-validation/passwordValidation.ts` and its test: the rule list.
- `apps/frontend/messages/{fi,sv}/contestantApp.*.json` and `adminApp.*.json`: the catalogues; `translations.test.ts` guards keys and same-as-English values.

### Established Patterns
- A catalogue correction changes text only; key and placeholder parity across seven locales is asserted by the translations tests.
- `Button` is `flex-nowrap` and DaisyUI's `.btn` sets no `white-space` (178 item N-2): wrapping needs a deliberate change.

### Integration Points
- Contestant entry routes under `apps/frontend/src/routes/contestant/` (login, register, email-sent) and `SetPasswordGate.svelte`.

</code_context>

<specifics>
## Specific Ideas

No specific requirements from the operator. Standard approaches apply within the decisions above.

</specifics>

<deferred>
## Deferred Ideas

- The da, et, fr and lb native reviews (the 2026-10-05 todo's other locales and the da part of the 179.1 todo), and 320 px fit in those locales.

</deferred>

---

*Phase: 206-candidate-flow-sign-off-language-fit-and-accessibility*
*Context gathered: 2026-12-05*
