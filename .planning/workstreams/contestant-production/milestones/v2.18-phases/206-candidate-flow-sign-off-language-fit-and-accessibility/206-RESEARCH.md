# Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility - Research

**Researched:** 2026-12-05
**Domain:** i18n review tooling (Paraglide JSON catalogues and Edge Function mail sentences), 320 px layout tests (Playwright geometry), WCAG 2.1 AA manual walk preparation, password rule list against browser-generated passwords, opt-in visual baselines
**Confidence:** HIGH for the codebase findings (read in the tree at `4be70b86a`), MEDIUM for the Button wrapping analysis (derived from the CSS, not yet measured in a browser), LOW for the browser password-generator shapes (no official spec; the sitting records them)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

The operator chose not to discuss any area ("none", 2026-12-05). Every decision below is the agent's default, made conservatively, and the planner may refine it within its intent.

#### Native review handoff (I18N-10)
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

#### 320 px fit (I18N-11)
- **D-73: scope.** fi, sv and en, as the requirement says; da, et, fr and lb are out (they wait for their own native review). The browser tests measure every screen:
  - the entry-flow screens in success criterion 3: registration, sign-in, nomination, profile, answers and preview;
  - the 178 todo's screens: login, sign-in, registration with each option open, address-for-code, code sign-in, email sent with a long address, forgot-password, set-password and reset;
  - the long buttons: "I have not set a password yet", "Use another email address", and the invalid set-password button's sentence.

  The tests extend `contestant-entry-phone` to the three locales and check for no horizontal scroll and no clipped text.
- **D-74: fix policy.** Fix the layout first: buttons wrap their text, with no clipping. Shorten a string only when wrapping cannot work. Any shortened fi or sv string is marked in the review sheet so the native reviewer sees it.

#### The walk sitting (A11Y-08, A11Y-13)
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

#### After the sitting
- **D-79: order of plans.**
  1. **Agent plans** first: fit tests and fixes, the review export, the walk script, the password harness and the baselines.
  2. **One checkpoint plan** (`autonomous: false`) for the operator's block. It records the findings in a findings file in the phase directory, and applies the returned review sheets.
  3. **Fix round:** the fixes are planned afterwards as a gap-closure round (`/gsd-plan-phase 206 --gaps`), because their content is unknown until the sitting. Each fix is pinned by a test or a scan, as success criterion 3 requires.
- **The phase closes** after the fix round's full-suite run.

### Claude's Discretion
- File formats (CSV vs XLSX for the sheets, screenshot sizes), the script and test file names, and how plans are split within the order above.

### Deferred Ideas (OUT OF SCOPE)
- The da, et, fr and lb native reviews (the 2026-10-05 todo's other locales and the da part of the 179.1 todo), and 320 px fit in those locales.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| I18N-11 | The entry flow's strings and long button labels fit 320 px in fi, sv and en | § 320 px fit: screens and how to reach them; § Button wrapping; § Clipped-text detection; Validation map rows SC1-a..e |
| I18N-10 | The Contestant App's fi and sv strings are reviewed by native speakers and corrected (with the sv part of the 179.1 todo) | § Native review: the string inventory (931 fi / 938 sv strings), export and apply design, the 179.1 approved-strings caveat |
| A11Y-08 | The whole candidate entry flow is walked by keyboard alone and with a screen reader, in fi and en, and every defect found is fixed | § Walk script: flow order, every carried row with its source, the rulings with recommended answers |
| A11Y-13 | A password a major browser suggests on the set-password view passes the rule list | § Password rules: the current rule list, `passwordrules`, the known suggestion shapes, the shape-driven harness |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** a failing, flaky or "did not run" E2E test blocks every plan. No retries-until-green, no skips. A void run (exit 8, `VOID-host-suspend.txt`) is not evidence: rerun under a new `--run-dir`.
- **Within-phase runs (ruling 2026-11-09):** no full run inside a plan. Each plan: every new or rewritten test seen red first, then green, in one-project runs; then one targeted green run per affected project after the last code commit (`tests/scripts/e2e-run.sh ... --project <p>`, one project per invocation; the wrapper keeps only its last `--project`). Each plan records per-project test-count deltas and title pins against the last full run. The phase's final plan (here: the gap round's last plan) makes one complete full run, judged against `209-full-2` plus the summed deltas.
- **Run form used by this workstream:** `flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>'` (209 EXECUTOR-BRIEF). `E2E_SLOW_HOST=1` is set on this box.
- **Preflight:** the served app must prove it is this checkout and must be scoped to the suite's project (`00000000-0000-0000-0000-0000000000e2`, `E2E_PROJECT_ID` in `.env`). No flag skips it. This matters for the visual container run (see Pitfall 6).
- **Comment hygiene** under `apps/`, `packages/`, `tests/`, `infra/`: no historical narrative, no `.planning/` paths, plan numbers or `D-NN` ids, only bare `see phase N`; `assert:comment-hygiene` gates the reference forms.
- **Localization:** every user-facing string in all seven catalogues; key and placeholder/HTML-tag parity across locales is asserted by `apps/frontend/src/lib/i18n/tests/translations.test.ts`; a non-en string equal to en's needs an allowlist entry.
- **Accessibility:** WCAG 2.1 AA; axe scans are wired through `assert:a11y-scan-wiring`.
- **TypeScript strictly** (no `any`), TSDoc on exported symbols, the code review checklist `.agents/code-review-checklist.md`.
- **Svelte 5 context rules** (no destructuring of reactive accessors) if any component is touched.
- **Never commit secrets.** Reviewers' names are personal data: the record states roles, not names (D-72 says roles).
- **Commits:** conventional, `(206-NN)` scope, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` / `Claude-Session: https://claude.ai/code/session_01SWZj9DgXGFLrovKmecLKUD`. No push. Every `gsd-sdk query` takes `--ws contestant-production`.

## Summary

Phase 206 is mostly preparation, then one operator sitting, then a gap round. Nothing in it needs a new package. The automated work splits into five independent pieces: (1) extending `contestant-entry-phone` from en-only to fi, sv and en with a real clipped-text check, plus the few layout fixes that check finds; (2) a reproducible string export (one CSV per locale) with key-to-screen mapping and phone screenshots, and a text-only apply script guarded by the translations tests; (3) a walk script that orders the success-criterion-3 flow and lists every carried row with its source; (4) a shape-driven unit test over `validatePasswordDetails`; (5) re-baselining the four opt-in `visual-regression` images in the pinned container.

Three findings change what the CONTEXT assumed. **First**, the "invalid set-password button's sentence" no longer exists as a button label: `PasswordSaveForm`'s main button always reads `common.account.setPassword.setPassword`, and the sentence `passwordNotValid` is now the field error the `PasswordSetter` shows after a failed submit. The 320 px test must measure that field error, not a button. **Second**, by CSS analysis the text of a full-width `Button` already wraps at spaces: `flex-nowrap` and DaisyUI 5.8.2's `flex-wrap:nowrap` govern the icon/label flex items, not text, and neither sets `white-space`. The real clipping risks are a single word wider than the line (the project's `.btn { hyphens-none }`), DaisyUI's `flex-shrink:0` on non-full-width variants, and `overflow-hidden` containers (the `Input` frame). So write the per-locale tests first and let them show what fails before changing `Button`. **Third**, opening a protected Contestant App page under `/fi/` or `/sv/` writes the account's `preferred_locale` (`(protected)/+layout.server.ts`), so per-locale tests under the shared base candidate's stored session change that account's stored language and must restore it.

**Primary recommendation:** Build in this order: the clip-aware geometry step and per-locale `contestant-entry-phone` tests, red-first; then the minimal layout fixes; then the export/apply tooling under `apps/frontend/scripts/translation-review/` with vitest coverage; then the walk script, the password harness and the visual re-baseline. Then the `autonomous: false` sitting plan, then `--gaps`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| 320 px fit (wrapping, no clipping) | Browser / Client (Svelte components, Tailwind/DaisyUI CSS) | — | Pure layout; fixed in `Button.svelte`, `app.css` or the specific screen |
| Fit verification | E2E (Playwright, `contestant-entry-phone`, `perm-contestant-nominations`) | Unit (jsdom class-rule test, like `labelWrap.test.ts`) | Geometry needs a real layout engine |
| String catalogues (fi/sv) | Frontend build input (`apps/frontend/messages/{fi,sv}/*.json`, compiled by Paraglide) | — | Text-only edits; key parity guarded by unit tests |
| Account-access mail sentences | API / Backend (Edge Function `_shared/mailTemplates.ts`) | — | Restated in TS because Edge Functions cannot read the catalogues; `mailTemplates.test.ts` guards them |
| Password rule list | Browser / Client (`passwordValidation.ts`, `PasswordSetter` `passwordrules`) | Auth service (`minimum_password_length = 8`, `password_requirements = ""` in `config.toml`; hosted via `infra/modules/supabase` `hosted-settings.json`) | Client rules are stricter than the server's; relaxing the client never conflicts with the server |
| Preferred-locale write on protected pages | Frontend Server (SSR) (`(protected)/+layout.server.ts`) | Auth (`user_metadata.preferred_locale`) | Side effect the per-locale tests must undo |
| Visual baselines | E2E in pinned Linux container (`tests/scripts/visual-container.sh`) | Host dev server | Baselines must be rendered in the CI-matching image |
| Walk script, review sheets, findings | Planning artefacts (phase dir) | — | Operator-facing; exempt from comment hygiene |

## Standard Stack

No new dependency. Everything uses what the repository already has.

### Core
| Library | Version (verified in tree) | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@playwright/test` | 1.63.0 [VERIFIED: node_modules] | 320 px tests, screenshots, visual baselines | The suite's runner; the container image is pinned to the matching `v1.63.0-noble` digest |
| `vitest` | catalog (frontend `test:unit`) [VERIFIED: apps/frontend/package.json] | Password shape harness, export/apply script tests, Button class-rule test | `apps/frontend/vitest.config.ts` has no `include` restriction, so `apps/frontend/scripts/**/*.test.ts` is collected |
| DaisyUI | 5.8.2 [VERIFIED: node_modules/daisyui/package.json] | `.btn` base styles | Its `.btn` sets `flex-wrap:nowrap; flex-shrink:0; height:var(--size)` and no `white-space` [VERIFIED: node_modules/daisyui/components/button.css] |
| Node | v24.21.0 [VERIFIED: `node --version`] | Export/apply scripts (`.mjs` or `.ts` with native type stripping) | Same runtime as `apps/frontend/scripts/compile-paraglide.ts` |

### Supporting (existing, reuse)
| Asset | Purpose | When to Use |
|---------|---------|-------------|
| `tests/tests/fixtures/shared/pageGeometry.fixture.ts` | `expectNoHorizontalOverflow`, `expectShowsWholeText`, `expectInside` | Every fit test; add the clip step here (see Pattern 2) |
| `contestantNominationEditor.expectNothingClipped()` | Existing clip check (h1-h3, p, legend, label, li within `main`) | Move it into `pageGeometry` as the shared step, extend the selector list, and keep the editor's method as a thin call |
| `tests/tests/utils/phoneViewports.ts` | `NARROW_PHONE` 320x568, `COMMON_PHONE` 390x844, `phoneUse()` | All fit tests |
| `tests/tests/utils/messages.ts` `messageOf(file, key, locale)` | Read a catalogue string in a test | Locale-aware assertions without hard-coded fi/sv text |
| `apps/frontend/src/lib/components/labelWrap.test.ts` | Precedent: a jsdom test that holds a CSS wrap rule in place | Template for a Button wrap-rule test if `Button` changes |
| `.planning/phases/179.1-review-fixes-access-database-rules-contestant-app/179.1-approved-strings.mjs` | Compares catalogues with every `179.1-<n>-approved-strings.json` | Run after applying sv corrections to the 179.1 keys (see Pitfall 4) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| CSV sheets | XLSX (`exceljs`, `xlsx`) | Adds a dependency (and a legitimacy audit). Excel and Google Sheets open UTF-8 CSV with a BOM. Use CSV. |
| An opt-in screenshot project | `testInfo.attach()` screenshots inside the fit tests | Attaching in default tests adds artefacts to every run and mixes deliverables into gates. Use a gated project (count delta 0). |
| Hand-written CSV parser | none in the repo | The parser is about 40 lines for RFC 4180 quoting. Hold it with round-trip tests. This is the one acceptable hand-roll, because the alternative is a new dependency. |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase. slopcheck was not run because there is nothing to check.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| (none) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
                 AGENT PLANS (wave 1, parallelisable)                         OPERATOR SITTING (checkpoint plan)           GAP ROUND
 ┌───────────────────────────────────────────────────────────┐
 │ catalogues fi/sv  ──► export script ──► 206-review/fi.csv  │──► native reviewers fill "corrected" ──► apply script ──► translations.test,
 │ mailTemplates.ts  ─┘      │   (key → screen map)   sv.csv  │                                            │            mailTemplates.test,
 │ app source (t('…')) ──────┘                                │                                            │            179.1-approved-strings.mjs,
 │ opt-in screenshot project ──► 206-review/shots/{fi,sv}/*.png│                                            ▼            targeted E2E of projects reading fi/sv text
 │                                                             │                                     206-FINDINGS.md ──► /gsd-plan-phase 206 --gaps
 │ entry screens at 320 px × {en,fi,sv} ──► geometry steps ──► red? ──► layout fix (Button / app.css / screen) ──► green
 │                                                             │                                            ▲
 │ walk script (206-WALK.md: flow rows + carried rows + rulings)│──► keyboard + VoiceOver/Safari (fi, en) ──┤
 │ password shape harness (vitest) ◄── recorded shapes ◄───────│──► Chrome / Firefox / Safari / manager ───┤
 │ visual-container.sh --update-snapshots-all ──► 4 baselines ─│──► operator signs off edge + images ──────┘
 └───────────────────────────────────────────────────────────┘
                                                                                             full-suite run (gap round's last plan), judged vs 209-full-2 (973) + deltas
```

### Recommended file layout
```
apps/frontend/scripts/translation-review/
├── exportReviewSheets.ts      # catalogues + mail sentences → one CSV per locale (+ JSON twin)
├── applyReviewSheets.ts       # returned CSV → text-only writes, refuses stale or structural changes
├── csv.ts                     # RFC 4180 write/read, delimiter detection, strict UTF-8
├── keyUsage.ts                # key → source files → route/screen
└── *.test.ts                  # round trip, stale guard, no key added/removed, placeholder parity
apps/frontend/src/lib/utils/password-validation/
└── passwordSuggestions.test.ts   # the shape harness (+ a shapes data module beside it)
tests/tests/specs/contestant/contestant-entry-phone.spec.ts   # extended to en/fi/sv
tests/tests/specs/review/translation-review-shots.spec.ts     # opt-in, gated project, 0 default tests
.planning/.../206-.../
├── 206-review/{fi,sv}.csv, shots/, README (instructions to reviewers, in en)
├── 206-WALK.md               # the walk script
└── 206-FINDINGS.md           # written at the sitting
```

### Pattern 1: Per-locale screen loops at 320 px
**What:** Loop `['en', 'fi', 'sv']` at `NARROW_PHONE`, and keep en at both widths (existing tests and titles unchanged). Each test reaches its screen through page-object steps that take a `locale`, then asserts no horizontal overflow and nothing clipped.
**Where locale threads through:** URLs are built as `(locale === 'en' ? '' : `/${locale}`) + buildRoute({ route, locale })`. That expression is duplicated in 8 fixtures (`contestantLoginPage.openSignIn`, `contestantRegisterPage.open`, `adminLoginPage.goToPage`, five voter fixtures). Extract one helper, for example `localePath(locale)` in `tests/tests/utils/`, and use it in the steps this phase touches. The e2e build's base locale is en: `staticSettings.supportedLocales` has en (`isDefault`), fi, sv; the suite project's `default_locale` answers no value, and the dev server logs "using en". Paraglide compiles all seven locales (`project.inlang/settings.json`). [VERIFIED: codebase, `tests/e2e-runs/209-full-2/devserver.log`]
**Fixture steps that hard-code `'en'` and need a `locale` parameter** (most locate by test id, so only the URL needs it): `contestantLoginPage.openEntryDirectly`, `followNoPasswordYet` (asserts `forgotPasswordPath` built for en at lines 456/467), `contestantRegisterPage` steps that assert the forgot-password path (line 676), `contestantForgotPasswordPage.open`, `contestantEmailSentPage.openDirectly` and its help-link assertion, `contestantSetPasswordGate.open`, `contestantPasswordResetPage.openDirectly`, `contestantIdentityProviderErrorPage.open`, `contestantProfilePage.open`, `contestantPreviewPage.open`, and the questions fixtures' open steps. Steps that read English messages (`messageOf(...)` with default `'en'`, for example the register page's `CODE_UNCONFIRMED_MESSAGE`) must pass the locale where they are used in a fi/sv test. [VERIFIED: grep of the fixtures]
**Wait for the locale:** after `goto`, poll `document.documentElement.lang` until it equals the locale, as `contestantNominationEditor.openStepInLocale` does. Otherwise a test can measure the en text during hydration.

### Pattern 2: One shared clipped-text step
**What:** Add `expectNothingClipped(scope?)` to `pageGeometry`, generalising the editor's version:
- Elements: `h1, h2, h3, p, legend, label, li, dt, dd, summary, button, a, [role=button], [role=radio] + *` (and the label `div` inside `.btn`) within `main` (or the page's dialog when one is open). Skip the visually hidden ones (`offsetParent === null`, or an `sr-only` clip rect).
- Two tests per element: (a) `scrollWidth > clientWidth + 1` (content wider than the box: text kept on one line, or a word too long); (b) the element's text-node client rects (`Range.getClientRects()`) lie within the viewport and within the nearest ancestor whose computed `overflow-x` is not `visible`. (b) catches text cut by an `overflow-hidden` frame such as `Input`'s `INPUT_CONTAINER` (`flex … overflow-hidden …`), which neither the page-width check nor (a) sees.
- Report each failure as `tag[data-testid]: first 60 chars`, like `expectNoHorizontalOverflow` does.

Then `contestantNominationEditor.expectNothingClipped` becomes a call to the shared step, so the perm-contestant-nominations `locales:` tests keep their titles and counts.

### Pattern 3: Text-only catalogue apply
```ts
// For each returned row whose "corrected" is non-empty and differs from "current":
//  1. resolve source: `catalogue:<locale>/<file>#<keyPath>` or `mail:<TEMPLATE_CONST>.<locale>.<part>`
//  2. refuse (exit 1, name the row) if the value now in the tree !== the row's "current" (stale sheet)
//  3. refuse if placeholders `{x}` or HTML tags differ from the en source (same rule as translations.test.ts)
//  4. write: JSON.parse → set leaf (plural variants through the `match` key) → JSON.stringify(…, null, 2) + '\n'
//     (key order is preserved by insertion order; run prettier on the touched files afterwards)
//     mail sentences: replace the exact string literal in mailTemplates.ts, refusing unless it occurs exactly once
//  5. assert: the set of leaf key paths before === after for every touched file
// Then: yarn workspace @openvaa/frontend test:unit src/lib/i18n/tests/translations.test.ts,
//       the Edge mailTemplates test, node .planning/phases/179.1-…/179.1-approved-strings.mjs <files>
```

### Anti-Patterns to Avoid
- **Adding `whitespace-normal` blindly to `.btn`:** nothing sets `nowrap` on `.btn` today, so the change would be a no-op that hides the real causes (long single words, `flex-shrink:0`, `overflow-hidden` frames). Measure first.
- **Hard-coding Finnish or Swedish text in specs:** read it with `messageOf(file, key, locale)`, so a reviewer's correction never breaks a test.
- **Running fi/sv tests under the base candidate session without restoring `preferred_locale`:** see Pitfall 2.
- **Putting the screenshot capture into default projects:** it changes counts and turns deliverables into gates.
- **`--update-snapshots` without `=all`:** mode `changed` skips images within tolerance (the script offers only `--update-snapshots-all` for that reason).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Page width check | a new overflow probe | `pageGeometry.expectNoHorizontalOverflow()` | Already handles the mobile layout-viewport trap and names offenders |
| Clipped text | per-spec `evaluate` snippets | one `pageGeometry.expectNothingClipped()` (moved from the editor fixture) | One definition for all locales and screens |
| Locale URL prefix | inline ternaries | one `localePath(locale)` helper | 8 copies exist; the base locale could change per instance |
| Key/placeholder parity after apply | custom checks only | `translations.test.ts` (keys, placeholders, HTML tags, same-as-en allowlist) and `mailTemplates.test.ts` | Already the project's guard |
| 179.1 approved values | ad-hoc diff | `179.1-approved-strings.mjs` | It refuses mismatches with the approved JSONs |
| Visual re-baseline | ad-hoc `docker run` | `tests/scripts/visual-container.sh --update-snapshots-all` | Encodes the mount path, port forward, pinned digest and evidence directory |
| Password rule tokens | a second rules string | `PasswordSetter`'s derived `passwordrules` (from `validatePasswordDetails('').details`) | Already follows the rule list |

**Key insight:** every guard this phase needs exists already. The new code is the export/apply tooling, the shared clip step and the shape harness.

## 320 px fit: screens, states and how to reach them (I18N-11, SC1)

Baseline: `contestant-entry-phone` = **28 tests** in `209-full-2`: 13 per width × {320, 390} plus 2 Admin-shared layout tests. All are en. [VERIFIED: results.json]

| # | Screen / state (D-73 source) | Reached by (existing steps) | Session | Covered today | Add |
|---|---|---|---|---|---|
| 1 | Login (entry) | `loginPage.openEntryDirectly` → `expectEntryShown` | none | en 320/390 | fi, sv @320 + clip |
| 2 | Sign-in, incl. "I have not set a password yet" (`common.account.noPasswordYet`: fi "En ole vielä asettanut salasanaa", sv "Jag har inte ställt in något lösenord än") | `openSignIn({ locale })` (has locale) | none | en | fi, sv + clip on the link/button |
| 3 | Registration, email option open | `registerPage.open(locale)` → `chooseMode('email')` | none | en | fi, sv |
| 4 | Registration, code option open | `chooseMode('code')` | none | en | fi, sv |
| 4b | Registration, identity-provider option | not reachable: the base dataset does not offer that mode [VERIFIED: spec header] | — | none | Walk row (CI1 below), or a fi/sv case in `contestant-identity-provider`'s phone describe (see Open Question 3) |
| 5 | Address for a valid code | `continueWithCode(open)` → `expectEmailEntryShown` | none | en | fi, sv |
| 6 | Code sign-in (used code) | `continueWithCode(used)` → `expectCodeSignInShown` | none | en | fi, sv |
| 7 | Email sent, 64-char local part; contains "Use another email address" (`common.account.emailSent.changeAddress`: fi "Käytä toista sähköpostiosoitetta", sv "Använd en annan e-postadress") | sign-in → type address → `followNoPasswordYet` → forgot-password submit → `expectShown({ wording: 'recovery', address })` → `expectAddressInsideScreen` | none | en | fi, sv (thread locale through `followNoPasswordYet` and the forgot-password path) |
| 8 | Forgot-password | `forgotPasswordPage.open` | none | en | fi, sv |
| 9 | IdP error, no-retry class (longest sentence) | `identityProviderErrorPage.open('configuration_error')` | none | en | fi, sv |
| 10 | Set-password view (long address) | `setPasswordGate.open` → `expectAddress` → `expectAddressInsideView` | `PASSWORDLESS_STORAGE_STATE` | en | fi, sv |
| 10b | **Set-password with an invalid password** (the "invalid sentence" of D-73) | new step: type a password failing the rules into both fields, press submit; `PasswordSetter.validate()` shows `common.account.setPassword.passwordNotValid` at the field (fi "Salasana ei täytä yllä olevia vaatimuksia.", sv "Lösenordet uppfyller inte kraven ovan.") and focuses it; nothing is saved | `PASSWORDLESS_STORAGE_STATE` | none | en @320/390, fi, sv @320 |
| 11 | Password reset | `passwordResetPage.openDirectly` | `STORAGE_STATE` | en | fi, sv |
| 12 | Profile (opening) | `profilePage.open` → `expectFitsViewport` | `STORAGE_STATE` | en | fi, sv |
| 13 | Profile with multiple-text translations shown | `openQuestionTranslations(/\[qu-info-multipleText\]/)` | `STORAGE_STATE` | en | fi, sv |
| 14 | Answers: questions overview | `contestantQuestionsOverviewPage` open | `STORAGE_STATE` | none | en, fi, sv @320 |
| 15 | Answers: one question page (longest-label opinion question) | `contestantQuestionPage` open | `STORAGE_STATE` | none (except `ordered-choices` in perm-candidate-editing) | en, fi, sv @320 |
| 16 | Preview | `contestantPreviewPage.open` | `STORAGE_STATE` | none | en, fi, sv @320 |
| 17 | Nomination editor (elections, constituencies, details: opening, error, removed) and nominations view | `perm-contestant-nominations/locales.spec.ts` `openStepInLocale` | editor storage state | **fi, sv @320 with clip check** (da..sv, 6 tests); en in `phone.spec.ts` (overflow only) | none needed for fi/sv; optionally add the shared clip step to `phone.spec.ts` (0 count delta) |

**Answers/preview note:** the voter-facing preview and the question pages read question texts from the seed. Where the base dataset has no fi/sv text, the page falls back to en. That is still a valid fit measure for the UI chrome. State it in the spec header.

**Server load of the added locales:** each seeded code is checked once per width per locale: en 2 + fi 1 + sv 1 = 4, inside the server's ten look-ups of one code in fifteen minutes. The per-caller limit (`access_caller_take`) returns 0 (no limit) unless `deployment_settings.behind_cloudflare` is true, so local runs are unaffected. Each long-address recovery uses a fresh unique address. [VERIFIED: `schema/506-invitation-rpcs.sql`, spec header]

**Expected count delta (estimate; the planner pins the exact titles):** about 17 screens × 2 locales (fi, sv @320) + the en additions (10b @320/390, 14, 15, 16 @320 or both widths) ≈ **+38 to +42** in `contestant-entry-phone`. Keep the existing 28 titles byte-identical, so the title pin shows only additions.

**Project placement:** `contestant-entry-phone` is in `PERM_CHAIN_ANCHOR` (it must finish before the first perm setup REPLACEs the settings row). Adding about 40 tests lengthens that phase of the schedule. Within the 180 s per-test ceiling of `E2E_SLOW_HOST`, each test is short.

## Button wrapping (D-74)

**Current state** [VERIFIED: `apps/frontend/src/lib/components/button/Button.svelte` lines 103-235; DaisyUI css; `app.css`]:
- Root classes: `btn group relative flex flex-nowrap min-h-touch min-w-touch h-auto items-center gap-y-6 gap-x-6`, plus `w-full` for `main`, `prominent` and the default variant; `icon` and `responsive-icon` get no width; `floating-icon` is round.
- DaisyUI 5.8.2 `.btn`: `display:inline-flex; flex-wrap:nowrap; flex-shrink:0; height:var(--size)` (overridden by `h-auto`), **no `white-space`**.
- `app.css`: `.btn { @apply hyphens-none }` and `.btn { @apply px-10 font-normal }`.
- Label: `<div class="first-letter:uppercase … flex-grow text-center [ml-[1.75rem]|mr-[1.75rem] with icon]"><span class="uc-first relative">text …</span></div>`.

**Analysis (MEDIUM, confirm red-first):** the label `div` is a flex item with `min-width:auto`, which resolves to its min-content width, the longest word. In a `w-full` button the text therefore already wraps at spaces. `flex-nowrap` keeps the icon and the label on one row, which is wanted. Clipping or overflow happens only when:
1. a single word is wider than the label box. `hyphens-none` forbids hyphenation, and Finnish compounds (for example "sähköpostiosoitetta", 19 letters) inside a 320 px button with an icon offset of 1.75 rem and `px-10` padding are the candidates;
2. a non-`w-full` variant sits in a flex row: DaisyUI's `flex-shrink:0` keeps it at max-content width and pushes the row wider than the viewport;
3. the caller passes `whitespace-nowrap`/`truncate` (none found in the entry surfaces; `Tabs.svelte` and some message components use `whitespace-nowrap` [VERIFIED: grep]).

**Minimal safe change, only if the red tests show 1 or 2:**
- label `div`: add `min-w-0 [overflow-wrap:anywhere]` (`break-words` is the weaker `overflow-wrap:break-word`; `anywhere` also lowers the min-content width, which is what lets the flex item shrink). A word breaks mid-word only when it cannot fit alone, and normal space-wrapping is unchanged.
- root: add `max-w-full` (a button is never wider than its container). For `icon` and `responsive-icon` in flex rows, also `shrink` if a test shows overflow; `min-w-touch` keeps the 44 px target.
- Do **not** remove `flex-nowrap` (the icon would wrap below the label) and do not touch `hyphens-none` globally (headings rely on it).
- Pin it with a jsdom class test beside `Button.svelte.test.ts`, in the style of `labelWrap.test.ts`, and with the 320 px browser tests that were red.

**Other components that risk clipping:** `Input` (`INPUT_CONTAINER` has `overflow-hidden`, so a long label or value is cut without widening the page; the label wrap rule in `app.css` helps labels only), `Tabs` (`whitespace-nowrap`), `ErrorMessage inline` (centred under start-aligned labels, 178 item), `AccountAddress` (long addresses; already asserted inside on two screens), `RegistrationModeSelector` radio labels, `HeroEmoji`, and `EmailSentScreen`'s "Send again (in {seconds}s)" with its suffix span.

## Native review (I18N-10, SC2)

### The inventory (leaf strings, plural variants counted separately) [VERIFIED: node walk of the catalogues at `4be70b86a`]

| Group | Files | fi | sv |
|---|---|---|---|
| Contestant App catalogues | `contestantApp.*` (18 files: actAs 6, basicInfo 30, common 21, entitySelection 4, error 5, help 4, home 25, identityProvider 27, login 11, logoutModal 9, nominations 82, notSupported 3, nothingToEdit 5, preview 6, privacy 2, questions 24, register 38, settings 8) | 310 | 310 |
| Shared catalogues the flow shows | `dynamic.json` 70, `common.json` 112, `components.json` 61, `authConfirm.json` 7 | 250 | 250 |
| Mails (Edge Function) | `apps/supabase/supabase/functions/_shared/mailTemplates.ts`: `SIGN_IN_MAIL_TEMPLATES` 5, `RECOVERY_MAIL_TEMPLATES` 5, `ADDRESS_CONFIRMATION_MAIL_TEMPLATES` 5, `ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES` 3 (208-06), `REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES` 9 (209-04); `DEFAULT_APP_NAMES` restates `dynamic.appName` | 27 | 27 |
| 208/208.1/209 Admin App drafts | `adminApp.contestants.json` 211 and `adminApp.pendingTasks.json` 133. Both files are entirely new since Phase 208 began (`a79b22bff`); 208.1's contestant-side drafts (`contestantApp.actAs`, part of `basicInfo`, `common.autosave.*`, `changedElsewhere`, `nominations`) are already in the first row | 344 | 344 |
| 179.1 sv part (voter catalogues) | `entityFilters.numeric.maxLabel`, `feedback.error.emailSubject`, `feedback.send`, `privacy.analytics.title`, `results.alliance.numShown` ×2 variants, plus the read-alongs `privacy.cookies.content` and `components.video.unmute` ("Avslöja"); `components.video.mute`/`replay` are already in `components.json` | — | 7 |
| **Total** | | **931** | **938** |

Derivation commands (to restate in the plan, so the numbers can be checked): a leaf walk of each file (strings, plus `match` variants of inlang plural messages, skipping `declarations`/`selectors`); `git show a79b22bff:<file>` against HEAD for the 208+ drafts.

**Scope note on `common.json` and `components.json`:** both serve the voter app too. Include every string, and fill "where shown" from the key-usage map. Sort Contestant-App rows first, in flow order, and put rows used only outside the Contestant App last, under a heading "also used elsewhere / not seen in the candidate flow". The reviewer can then stop at the Contestant App part without the export dropping anything D-71 might mean.

**Priority rows inside the sheet** (mark them "read first"): the five `{contestantAppName}` sentences and the three `dynamic.contestantAppName.*` names (todo 2026-10-05, with each name substituted into each sentence); the 179/179.1/179.2 lists merged into that todo (`authConfirm` 7, `contestantApp.register` 5, `nominations` 7, `emailSent` 4, …); the sv label `common.login` ("Registrera dig", 178 UAT 11); 201's `changed` message after a forwarded refusal ("They are shown here as they are now"); 203's new mail subjects (203-VALIDATION manual row); and 208/209's notice mails and history labels.

### Key → screen mapping (feasible, mostly automatic)
- 612 distinct literal keys of these namespaces appear in `apps/frontend/src` as `'namespace.key…'` strings (including non-`t()` holders such as `passwordValidation.ts`'s `message:` fields). [VERIFIED: grep]
- Dynamic keys are 9 template-literal sites in contestant code, all of the form `` t(`prefix.${textType}`) `` (textType = candidate/organization) or `` `common.${type}.singular|plural` `` and `` `components.video.${…}` ``. Resolve them by prefix: a leaf whose path starts with a template's static prefix maps to that file. [VERIFIED: grep listing]
- File → screen: `routes/contestant/<path>/+page.svelte` → route path (strip groups such as `(protected)`, `(nominated)`, `(edit)`); `routes/auth/confirm` → "confirm page"; `lib/contestant/gates/*Gate.svelte` → the gate's name (set-password, terms of use, identity provider CI1); `lib/contestant/components/<X>` and `lib/components/<X>` → "component X (used on: …)" by one level of importer grep; `lib/admin/**` and `routes/admin/**` → Admin App screens; `_shared/mailTemplates.ts` → "mail: sign-in / recovery / …".
- Unmapped leaves go in "where shown: not found by the map". The agent fills them by hand before sending, or they are dead keys (record them; do not delete them in this phase, since the apply script never removes keys).
- **Width column:** fill it for keys rendered as a `Button` `text=`, a tab label, a radio option label or an `h1` on entry screens (found by the same grep: `text={t('…')}`). Write it as "button at 320 px: wraps between words; one word must fit about N characters", where N comes from the measured label box at 320 px (measure it once in the screenshot spec and write the number into the sheet's README; do not guess it).

### Sheet format
- One CSV per locale, UTF-8 **with BOM**, comma-delimited, RFC 4180 quoting, CRLF line ends (Excel-friendly). Columns: `id` (stable source reference, e.g. `catalogue:fi/common.json#common.account.emailSent.changeAddress` or `mail:SIGN_IN_MAIL_TEMPLATES.fi.subject`), `key`, `en`, `current`, `where shown`, `width limit`, `note` (for example "shortened to fit 320 px; was: …" per D-74, or "read first"), `corrected`, `reviewer comment`.
- Also write a JSON twin with the same rows. The apply script compares the returned CSV's `current` with the JSON's and refuses rows whose `id` is unknown.
- Excel in a Finnish or Swedish locale may re-save CSV with `;` and in a legacy code page: the reader detects the delimiter from the header row and decodes with `TextDecoder('utf-8', { fatal: true })`, refusing anything else with an instruction to "save as CSV UTF-8".
- Reviewer instructions (`206-review/README.md`, in en; reviewers are native fi/sv speakers): fill only `corrected`; keep `{placeholders}` and `<tags>` exactly; leave a row empty if the text is fine.

### Screenshots (D-72)
- An opt-in project (e.g. `translation-review-shots`, gated by an environment variable the way `visual-regression` is gated by `PLAYWRIGHT_VISUAL`) that visits the screens of the fit table in fi and sv at 390 px (readable) and saves full-page PNGs named `<nn>-<screen>.png` into a run directory. The plan copies them into `206-review/shots/{fi,sv}/`. These are not baselines and need no container. The default-run count is unchanged.
- Re-use the fit spec's page-object steps, so both reach the same states.

### The apply step and its guards
1. `applyReviewSheets` (Pattern 3): refuses stale rows, placeholder or HTML-tag changes, unknown ids, and any key-set change.
2. `yarn workspace @openvaa/frontend vitest run src/lib/i18n/tests/translations.test.ts` (keys, placeholders, HTML tags, same-as-en allowlist), then `prettier --check apps/frontend/messages`.
3. The mail sentences: `mailTemplates.test.ts` (it also holds `DEFAULT_APP_NAMES` equal to `dynamic.appName`; a corrected `dynamic.appName` must be mirrored there).
4. `node .planning/phases/179.1-review-fixes-access-database-rules-contestant-app/179.1-approved-strings.mjs components.json entityFilters.json feedback.json privacy.json results.json` (see Pitfall 4).
5. Targeted E2E of the projects whose specs read fi/sv catalogue text: `contestant-entry-phone`, `perm-contestant-nominations`, `voter-locale-prefix`, `candidate-mail`, `perm-localisation-positive`, `contestant-identity-provider`, plus any project whose fixture `messageOf(..., 'fi'|'sv')` reads a corrected key (grep before running).

## Walk script (A11Y-08, SC3) — content and carried rows

**Flow order for 206-WALK.md** (each row: step, expected, pass/fail, note; run keyboard-only in fi and en, then VoiceOver + Safari in fi and en; NVDA + Firefox if the operator has Windows):
1. Login screen → "register" → registration mode selector (radio group: one tab stop, arrows move, only the chosen panel in the DOM).
2. Code registration: valid code → address entered twice with a mismatch → error announced (`role="alert"`), field described, first field in error focused → corrected → continue.
3. Email sent: countdown, "Send again" stays a tab stop while unavailable and is announced as unavailable; 65 s of wall clock against the server's 60 (178 UAT 6); "Use another email address".
4. Mailed link → **confirm page** (`/auth/confirm`, built since 178's U-30: verifies only on Continue) (178 UAT 7).
5. Set-password gate: address announced with its label; an invalid password's error announced and focused; save; **browser and manager password suggestions recorded here** (A11Y-13); a passwordless **project-scope** user passes the gate, and the next load does not read `password_set` false after `updateUser` (178 UAT 9).
6. Terms-of-use gate → home (task list as a list under VoiceOver: 201 row 9).
7. Nominations: define a nomination, choose Other and type a name, remove and keep, press the main button with a card unfinished, all by keyboard (201 row 4); what VoiceOver announces for the parent group, Remove/Keep, the details message region and the editor as a whole (201 rows 4-7); the pointer half of row 5 (focus after a pointer choice; the chosen row's fill told apart in light and dark).
8. Profile: autosave status line and the move announcement voiced (205-VALIDATION manual row); dirty profile → navigate away → native `window.confirm` of PreventNavigation by keyboard and screen reader (Phase 200).
9. Answers: question list, one question, the "all" view; dirty question → PreventNavigation confirm.
10. Preview.
11. Settings → log out (logout modal) → sign in again on the sign-in screen (tab order of the sign-in screen, 178 UAT 3).

**Carried rows to list verbatim, with their sources:**

| Row | Source | Needs |
|---|---|---|
| P200-a: control edge (`--control-edge-color`) visual sign-off, both themes, shaded and unshaded pages | `200-04-SUMMARY.md` § Carried to Phase 206's manual sitting | operator judgement |
| P200-b: stale `visual-regression` baselines (`voter-results-*`, `contestant-preview-*`, every baseline with a form control) | same | agent regenerates (D-78); operator looks at the four new images |
| P200-c: PreventNavigation's native `window.confirm`, keyboard and screen reader | same | walk |
| P201 rows 4-7: screen-reader announcements in en (parent group, Remove/Keep, details message region, editor) | `201-06-SUMMARY.md` § Carried to Phase 206; `evidence/201-06-reads.md` | walk |
| P201 row 4 (keyboard half), row 5 (pointer half), row 9 (VoiceOver + Safari: home tasks, nominations list, details cards) | same | walk |
| P201 row 8: `role="status"` on the constituency step's "no election here" sentence (`constituencies/+page.svelte`, rendered when `noElectionHeld`), and none on the election step's hint (`HINT_ID`, static) | same; D-201-17 | **ruling**. Recommended: keep as is. The constituency sentence appears in response to a choice, so a polite status announcement is correct; the election hint is present at load and associated by id, so a live role would add nothing |
| P201 row 10: should a `Button` with an `href` be announced as a button? `Button.svelte` sets `role="button"` on both the `<button>` and the `<a>` branch | same; 178 UAT 8 ("the forgot-password link announced as a button") | **ruling**. Recommended: no. An `<a href>` that navigates is a link (WCAG 4.1.2 name, role, value; the APG distinguishes links that navigate from buttons that act). Drop `role="button"` on the `<a>` branch and keep it only where a link acts like a button. This is a component-wide change across every `href` Button, so it belongs in the gap round with a test of the role per branch [ASSUMED: recommendation, operator decides] |
| P201 row 11: voter's election page with an election name longer than 320 px | `evidence/201-06-reads.md` ("CARRY: row 11") | walk, or automate in the gap round with its own voter state |
| P201 stated limits: the nominations view's seventh state (no facts) unreachable; the transient rebuild frame after a `changed` refusal (loading face only scanned) | 201-06 SUMMARY | operator accepts as stated limits |
| P201 wording: the `changed` message after a forwarded refusal ("They are shown here as they are now") | 201-06 SUMMARY | native review (en wording ruling) |
| 178 UAT 1 (N-6): password managers in two browsers (sign in from a saved account; save on set-password and reset under the right address; code-reuse sign-in fill; nothing on the code field) | `.planning/phases/178-sign-in-email-code-registration/178-UAT.md` test 1 | walk (A11Y-13 sitting) |
| 178 UAT 3: whole entry flow by keyboard and screen reader (incl. sign-in tab order) | test 3; todo `2026-10-16-178-the-entry-flow-by-keyboard-and-with-a-screen-reader.md` | walk |
| 178 UAT 6: 65 s against the server's 60 for the resend | test 6 | walk |
| 178 UAT 7 (U-30): the confirm page between the mailed link and its verification | test 7 | walk (the page exists now: walk it, no build decision left) |
| 178 UAT 8: rendered-screen details of 178-09..19: `ErrorMessage inline` centred under start-aligned labels; forgot-password link announced as a button (→ row 10); the code sign-in's long refusal sentence; the login footer's placement; the reset page's support button; E, D1, D2 with no document title for a moment; the IdP panel of the selector at phone width | test 8 | operator acceptance per item |
| 178 UAT 9: passwordless project-scope user through the gate; the access token after `updateUser`; whether a stored link session lasts a whole run | test 9 | walk (agent prepares the user: see Open Question 4) |
| 179 UAT 1-2: CI2 in three classes (cancelled, retry, noRetry) and CI1 in five variants, light and dark, phone and desktop | `.planning/phases/179-identity-provider-registration-coverage-close/179-UAT.md` | walk. Needs the identity provider's test environment, which only `e2e-run.sh` prepares; for a manual sitting, the agent must serve `identity-callback` with that environment or record CI1 as walked on staging |
| 179 UAT 4: "Use a different address" mis-press on CI1 (`switched` in `IdentityProviderGate.svelte` is one-way) | same | walk (was "pass" at 179 UAT; reconfirm) |
| 202-05 Task 2: served `projects.default_locale` column walk en → fi → sv | `202-VERIFICATION.md` deferred | optional here ("Phase 207, or Phase 206's sitting if it serves the fi build first") |

**Recording:** reader, browser, OS and versions (D-76) at the top of the findings file.

## Password rules (A11Y-13, SC4)

**The rule list** (`apps/frontend/src/lib/utils/password-validation/passwordValidation.ts`) [VERIFIED]:
- enforced: `length ≥ 8`; `uppercase` (a letter equal to its upper case); `lowercase`; `number` (`[0-9]`); `symbol` (any character that is neither a letter nor a digit, so `-`, `_`, `.`, a space all count); `username` (the password must not contain the account's address, case-insensitive; negative and enforced).
- not enforced: `repetition` (4 equal characters in a row; negative, not enforced).
- `username` is the account email (`PasswordSaveForm` passes `username={email}`).
- `PasswordSetter` states `passwordrules="minlength: 8; required: upper; required: lower; required: digit; required: special;"` on the first field only, derived from the rule keys (asserted in `PasswordSetter.svelte.test.ts`).
- Server: `minimum_password_length = 8`, `password_requirements = ""` (`apps/supabase/supabase/config.toml`); hosted settings are written only by `infra/modules/supabase` `hosted-settings.json`. A suggestion the client accepts is never refused by the server.
- The same `PasswordSetter` serves the set-password gate, the reset page, the Contestant App settings page, and (through `PasswordSaveForm`) the Admin App's account flows. A rule change affects all of them.

**Known suggestion shapes (to be confirmed at the sitting; never record the password):**

| Source | Shape as publicly described | Passes today? | Confidence |
|---|---|---|---|
| Safari / iCloud Keychain "Strong Password" | 20 characters, three groups of 6 separated by `-`, with upper, lower and digit; honours `passwordrules` (Apple proposed the attribute) | yes (the hyphen is a symbol) | MEDIUM [CITED: developer.apple.com/password-rules; stefanjudis.com] |
| Chrome | 15 characters of upper, lower and digit, with symbols added when the site is known to require them; whether Chrome reads `passwordrules` is unconfirmed | **fails** `symbol` if no symbol is added | LOW [ASSUMED from bugzilla 1548393's description of Chromium's format, Google's Password Manager blog and one blog report of a non-compliant Chrome suggestion] |
| Firefox | 15 characters; symbols added to generated passwords since Firefox 113 | likely yes | LOW-MEDIUM [CITED: bugzilla 1559986 resolved in 113, via search snippet; source not fetched] |
| 1Password / Bitwarden | configurable; both read `passwordrules` | yes when honoured | LOW [ASSUMED] |

The network sandbox refused mozilla.org source hosts (dxr, searchfox, bugzilla) and the GitHub API, so the generator sources could not be read. The sitting is the authority, which is exactly D-77's design.

**Harness design (build before the sitting):**
```ts
// passwordSuggestionShapes.ts (data), passwordSuggestions.test.ts (test), beside passwordValidation.ts
export interface SuggestionShape {
  source: string;               // 'Chrome 131 (macOS)', 'Safari 18', '1Password 8', …
  surface: 'set-password' | 'reset';
  length: number;
  classes: { lower: boolean; upper: boolean; digit: boolean; symbol: boolean };
  symbols?: string;             // the symbol characters seen, e.g. '-' (never the password)
  recordedOn: string;           // ISO date of the sitting
}
export const RECORDED_SHAPES: ReadonlyArray<SuggestionShape> = [];   // filled at the sitting

/** A deterministic witness with exactly the shape's length and classes, no run of 4, no '@'. */
function witness(shape: SuggestionShape): string { /* cycle through the present classes */ }

describe('the witness is faithful', () => { /* for a grid of shapes: length and class set of witness(shape) equal the shape */ });
describe('every recorded browser suggestion passes the rule list', () => {
  test.each(RECORDED_SHAPES)('$source on $surface', (shape) => {
    expect(validatePasswordDetails(witness(shape), 'candidate.with.a.long.address@example.org').status).toBe(true);
  });
});
describe('verdicts on the publicly described shapes (pre-sitting)', () => {
  // each with its expected verdict today, e.g. a 15-char upper/lower/digit shape → false (fails `symbol`)
});
```
- Before the sitting, `RECORDED_SHAPES` is empty and `test.each([])` is a no-op. Add one guard test that fails when the list is empty **only after** the sitting plan flips a constant (or simply have the checkpoint plan add the rows and the "non-empty" assertion in the same commit), so the harness cannot stay vacuous after the sitting.
- **If a shape fails (findings time, not locked):** the recommended relaxation is "length ≥ L passes without the class rules". With L = 15, Chrome's and Firefox's described 15-character suggestions pass, and the `username` rule stays enforced. `passwordrules` cannot express "either long or complex" (its lines are ANDed), so keep the current tokens: browsers that honour them produce compliant suggestions anyway, and those that ignore them are rescued by length. The `PasswordValidator` checklist UI must then show the alternative, which needs new catalogue keys in seven locales (and they join the native review). NIST SP 800-63B-4 recommends against composition rules and for length [ASSUMED: recalled, not fetched this session].

## Visual baselines (D-78)

- Exactly four baselines exist: `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/{voter-results-desktop,voter-results-mobile,contestant-preview-desktop,contestant-preview-mobile}.png`, last committed in `9d7bd544a` (2026-11-21), before Phase 200's control-edge and component changes. Treat all four as stale (Phase 200 names `voter-results-*`, `contestant-preview-*` and every baseline with a form control). [VERIFIED: find, git log]
- Project `visual-regression` exists only with `PLAYWRIGHT_VISUAL=1`; it depends on `data-setup-base` and `auth-setup`; `maxDiffPixels: 200`. It is not in the default run and not in CI's main workflow (no `.github/workflows` hit).
- Procedure (`tests/scripts/visual-container.sh` is the single source; do not restate it in code comments):
  1. `yarn build`.
  2. Stack up (`openvaa-stack-up`). The script header says `yarn db:reset && yarn db:seed --template e2e/base`; that predates project scoping. The suite seeds its own project through `data-setup-base`, which the container run includes as a dependency.
  3. Host dev server **scoped to the suite's project**: `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0`. Without it, the preflight aborts on the project-id comparison (Pitfall 6).
  4. `docker pull mcr.microsoft.com/playwright@sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27`. The image is **absent** on this box and the script refuses to pull (exit 4); `mcr.microsoft.com` answered 200 through the proxy.
  5. `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-rebaseline --update-snapshots-all`, then a verifying run without update (`--run-dir tests/e2e-runs/206-visual-verify`) that must be green.
  6. Commit the four PNGs; the operator looks at them in the sitting.
- No run of `visual-container.sh` is recorded under `tests/e2e-runs/` in this checkout, so the procedure's current health is unproven. Plan a `--list` or an egress control first and budget for one repair (Open Question 2).

## Runtime State Inventory

Not a rename phase. One runtime-state item matters for the review: a project's `app_settings.translationOverrides` (for example `dynamic.appName`, the mail overrides `accountAccess.<mail>.<part>`) overrides catalogue defaults at runtime. Corrected defaults do not change a deployed project that overrides the same key. Note this in the review record; it is not a migration.

## Common Pitfalls

### Pitfall 1: Measuring a button that no longer exists
**What goes wrong:** a test looks for the set-password main button reading "The password does not meet the requirements above."
**Why:** the main button always reads `setPassword.setPassword` now; the sentence is the field error after a failed submit (`PasswordSetter.validate()`).
**How to avoid:** measure the field error (`ErrorMessage` at the first field) after a failed submit, in en, fi and sv.

### Pitfall 2: Per-locale visits rewrite the account's stored language
**What goes wrong:** opening `/fi/contestant/...` under `STORAGE_STATE` (the base candidate) or `PASSWORDLESS_STORAGE_STATE` makes the protected layout call `updateUserSettings({ language: 'fi' })`, which stores `user_metadata.preferred_locale` and rewrites the session cookie.
**Why:** `routes/contestant/(protected)/+layout.server.ts` stores the language the user uses now (Phase 203).
**How to avoid:** in `afterAll`, reset those users' `preferred_locale` to their seeded value through the admin client (the base candidate's mails are then sent in the stored language), or end each locale group with an en visit. `candidate-mail` uses its own users and is not affected. Assert the restore, as the spec already does for its invitations.

### Pitfall 3: Fixture steps that assert en URLs
**What goes wrong:** a fi test fails in `followNoPasswordYet` because the step expects the en `forgotPasswordPath`.
**How to avoid:** thread `locale` through every step on the path (list in Pattern 1). Run the new fi/sv tests red-first against a planted break, not against a fixture bug.

### Pitfall 4: The 179.1 approved-strings caveat
**What goes wrong:** a corrected sv value for one of the 179.1-87 keys makes `179.1-approved-strings.mjs` report a mismatch.
**How to avoid:** when a corrected value lands on an entry of `.planning/phases/179.1-review-fixes-access-database-rules-contestant-app/179.1-87-approved-strings.json` (or `-70`, `-80`, `-81`), write the new value into that JSON's `values` word for word, in the same commit. The todo states this. Then run the script on the touched files.

### Pitfall 5: A correction equal to English
**What goes wrong:** a reviewer corrects sv `feedback.send` to "Feedback" or similar, equal to en, and `translations.test.ts` refuses it ("no string of another locale equals the base locale's … but those the allowlist names").
**How to avoid:** the apply script flags `corrected === en` rows; the plan adds the allowlist entry with the reviewer's confirmation.

### Pitfall 6: Visual container against an unscoped server
**What goes wrong:** the preflight aborts, naming two project ids.
**How to avoid:** start the host server with `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2` (and `--host 0.0.0.0` on the workspace script, never `yarn dev --host`).

### Pitfall 7: Mail sentences live in TypeScript, not in the catalogues
**What goes wrong:** the export misses the 27 mail sentences, or the apply script edits the catalogue `dynamic.appName` but not `DEFAULT_APP_NAMES`.
**How to avoid:** export the mail templates as `mail:` rows; apply them by unique string-literal replacement; run `mailTemplates.test.ts`, which holds `DEFAULT_APP_NAMES` equal to the catalogues.

### Pitfall 8: HTML in messages rendered with `{@html}`
**What goes wrong:** a corrected string adds or loses a tag (for example `recoveryTo`'s `<strong>{email}</strong>`).
**How to avoid:** the apply script refuses tag changes, and the tag-parity test catches the rest. The rendering path sanitises (`sanitizeHtml`), but parity is the contract.

### Pitfall 9: Counting the screenshot project
**What goes wrong:** the screenshot capture enters the default run and the full-run reconciliation is off by N.
**How to avoid:** gate it like `visual-regression` and state "0 default tests" in the plan's delta table.

### Pitfall 10: Comment hygiene in tests
**What goes wrong:** spec headers cite "D-73" or ".planning/…" paths.
**How to avoid:** describe what the tests measure; at most "see phase 206".

## Code Examples

### The existing clip check to generalise
```ts
// Source: tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts:571
const clipped = [...main.querySelectorAll<HTMLElement>('h1, h2, h3, p, legend, label, li')]
  .filter((element) => element.offsetParent !== null && element.scrollWidth > element.clientWidth + 1)
```

### The existing locale-prefixed open
```ts
// Source: tests/tests/fixtures/contestant/contestantRegisterPage.fixture.ts:164
async open(locale = 'en'): Promise<void> {
  await page.goto((locale === 'en' ? '' : `/${locale}`) + buildRoute({ route: 'ContestantAppRegister', locale }));
```

### The rule list's `passwordrules`
```ts
// Source: apps/frontend/src/lib/components/passwordSetter/PasswordSetter.svelte:112
const passwordrules = [`minlength: ${minPasswordLength}`, ...Object.keys(validatePasswordDetails('').details)
  .filter((rule) => Object.hasOwn(CHARACTER_CLASS_TOKENS, rule))
  .map((rule) => `required: ${CHARACTER_CLASS_TOKENS[rule]}`)].join('; ') + ';';
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Set-password main button reads the validation sentence when invalid | Fixed "Set password" label; the error is shown at the field after submit | 178 → later (PasswordSaveForm/PasswordSetter `validate()`) | D-73's third "long button" is now a field error |
| U-30: the mailed link verified on open | `/auth/confirm` verifies on Continue | after 178 (179.x) | 178 UAT 7 is a walk row, not a build decision |
| Password composition rules | NIST SP 800-63B-4 favours length over composition [ASSUMED] | 2024-2025 | Supports D-77's recommended relaxation |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Chrome's default suggestion has no symbol unless the site requires one, and Chrome may not read `passwordrules` | Password rules | If wrong, no relaxation is needed; the harness records the truth either way |
| A2 | Firefox ≥ 113 includes symbols in generated passwords | Password rules | Same as A1 |
| A3 | Safari's suggestion is 20 characters in `xxxxxx-xxxxxx-xxxxxx` with upper, lower and digit | Password rules | Low; it is recorded at the sitting |
| A4 | NIST SP 800-63B-4: minimum 15 for single-factor passwords, no composition rules | Password rules / State of the Art | Only colours the recommendation; the operator decides |
| A5 | Button text already wraps at spaces in `w-full` variants (CSS analysis) | Button wrapping | If wrong, the Button change is needed regardless; the red-first tests decide |
| A6 | Recommended rulings: keep `role="status"` as is (row 8); `<a href>` Buttons should be links (row 10) | Walk script | Operator rules; the row-10 change is component-wide |
| A7 | The visual container procedure works on this box once the image is pulled and the server is scoped | Visual baselines | A repair plan task may be needed |
| A8 | About +38 to +42 tests in `contestant-entry-phone` | 320 px fit | Planning estimate only; the plan pins exact titles |

## Open Questions (RESOLVED where a default applies)

1. **Does `common.json`/`components.json` go in whole?** RESOLVED (plan 05; default): yes, whole, with non-Contestant rows sorted last and labelled. The planner may filter them instead if the operator prefers a shorter sheet.
2. **Is `visual-container.sh` healthy since project scoping?** RESOLVED (plan 09: one repair of the script allowed if it fails under project scoping). Was unknown: no recorded run in `tests/e2e-runs/`. Recommendation: the baseline plan starts with the `--egress-control-only` or a `--list` control and allows one repair commit to the script's header prerequisites (comment-only) if step 2 or 3 is stale.
3. **CI1 (identity-provider registration) at 320 px in fi/sv:** RESOLVED (plan 04: fi and sv 320 px tests in `contestant-identity-provider`). the base dataset cannot show the selector's IdP panel. `contestant-identity-provider` measures the pending-address view and the home at both phone widths in en (under the wrapper's IdP environment). Recommendation: add fi and sv @320 for the pending-address view there (small delta, and that project already owns the state). Otherwise record it explicitly as a walk row (179 UAT 2 already walks CI1).
4. **A passwordless project-scope user for the walk (178 UAT 9):** RESOLVED (plan 08: `tests/scripts/manual-walk-setup.ts`, documented in `206-WALK.md`). the sitting needs one prepared on the local stack (or staging). Recommendation: the walk-script plan writes a short `dev-seed` or admin-client recipe into 206-WALK.md and does not commit credentials.
5. **Which reviewer roles and dates?** RESOLVED (plan 10: filled at the checkpoint); the record names roles only.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | scripts, tests | yes | v24.21.0 | — |
| Yarn | workspace commands | yes | /opt/node22/bin/yarn | — |
| Docker daemon | Supabase, visual container | yes (running now; `openvaa-stack-up` starts it after boot) | — | — |
| Supabase local stack | E2E | yes (containers up) | — | `openvaa-stack-up` |
| Playwright | E2E | yes | 1.63.0 | — |
| Pinned Playwright image `mcr.microsoft.com/playwright@sha256:eff16c30…` | visual re-baseline | **no** (absent locally) | — | `docker pull` by digest; mcr.microsoft.com reachable (HTTP 200) |
| Safari + VoiceOver, Chrome, Firefox, a password manager | the sitting | operator's machine only | — | NVDA + Firefox only if Windows (D-76) |
| Identity provider test environment | CI1/CI2 manual walk | only inside `e2e-run.sh` | — | walk CI1/CI2 on staging, or serve `identity-callback` with the wrapper's environment by hand |

**Missing dependencies with no fallback:** none for the agent plans.
**Missing dependencies with fallback:** the pinned image (pull it).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (frontend `test:unit`), Playwright 1.63.0 (E2E), the repository's `assert:*` scripts |
| Config file | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run <file>` |
| Full suite command | `yarn test:unit`; the full E2E only in the gap round's last plan: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req / SC | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| I18N-11 / SC1-a | Entry screens 1-13 (incl. 10b) fit 320 px in fi and sv: no horizontal scroll, nothing clipped | E2E | `e2e-run.sh … --project contestant-entry-phone` | ✅ spec, ❌ fi/sv tests (Wave 0) |
| I18N-11 / SC1-b | Answers and preview (14-16) fit 320 px in en, fi, sv | E2E | same project | ❌ Wave 0 |
| I18N-11 / SC1-c | Nominations fit 320 px in fi, sv (existing) and en | E2E | `--project perm-contestant-nominations` | ✅ (`locales.spec.ts`, `phone.spec.ts`) |
| I18N-11 / SC1-d | Long labels wrap ("I have not set a password yet", "Use another email address", the invalid-password sentence) | E2E (clip step on the element) + unit (Button class rule, if Button changes) | entry-phone project; `vitest run src/lib/components/button` | ❌ Wave 0 |
| I18N-11 / SC1-e | Shared clip step catches a planted `white-space:nowrap` / `overflow-hidden` cut | E2E red run with a planted break (as `201-06-red.py` did) | targeted run with the plant | ❌ Wave 0 |
| I18N-10 / SC2 | Export covers every in-scope leaf (931 fi / 938 sv), maps keys to screens, round-trips CSV | unit | `vitest run apps/frontend/scripts/translation-review` | ❌ Wave 0 |
| I18N-10 / SC2 | Apply changes text only: stale refusal, key-set invariance, placeholder/tag parity, unique mail literal | unit | same | ❌ Wave 0 |
| I18N-10 / SC2 | After apply: catalogue guards green | unit + script | `vitest run src/lib/i18n/tests/translations.test.ts`; mailTemplates test; `179.1-approved-strings.mjs` | ✅ |
| I18N-10 / SC2 | Native reading and record (date, scope, roles) | **operator checkpoint** | — | manual |
| A11Y-08 / SC3 | Keyboard and screen-reader walk in fi and en, recorded | **operator checkpoint** (206-WALK.md → 206-FINDINGS.md) | — | manual |
| A11Y-08 / SC3 | Every defect pinned by a test or scan | E2E / unit in the gap round | per finding | gap round |
| A11Y-08 (regression) | Existing scans stay green | E2E | `--project contestant-entry-scan`, `--project contestant-a11y-scan` | ✅ |
| A11Y-13 / SC4 | Recorded shapes pass the rule list; the witness is faithful | unit | `vitest run src/lib/utils/password-validation` | ❌ Wave 0 (harness), filled at the sitting |
| A11Y-13 / SC4 | `passwordrules` follows the rules | unit | `vitest run src/lib/components/passwordSetter` | ✅ |
| D-78 | Four baselines regenerated and verified green in the pinned container | E2E (opt-in) | `tests/scripts/visual-container.sh --run-dir … [--update-snapshots-all]` | ✅ script, stale images |

### Sampling Rate
- **Per task commit:** the touched unit files (`vitest run <file>`), `yarn typecheck:tests` for spec/fixture changes, eslint and prettier on touched files, `yarn assert:comment-hygiene`.
- **Per plan:** each new or rewritten E2E test red then green in one-project runs; one targeted green run per affected project after the last code commit (`contestant-entry-phone`; `perm-contestant-nominations` if `expectNothingClipped` moves; `contestant-identity-provider` if Open Question 3 adds tests; `contestant-entry-scan`/`contestant-a11y-scan` if a component under them changes; any project whose spec reads a corrected key after the apply). Record per-project deltas and title pins against `209-full-2` (973; `contestant-entry-phone` 28, `perm-contestant-nominations` 164, `contestant-entry-scan` 45, `contestant-a11y-scan` 41, `contestant-identity-provider` 44, `a11y-smoke` 20, `voter-locale-prefix` 3, `candidate-mail` 3, `perm-localisation-positive` 2; HEAD `ceb047ce1`; 60.5 min).
- **Phase gate:** the gap round's last plan makes the full run and reconciles 973 + the summed deltas (the screenshot and visual projects add 0).

### Wave 0 Gaps
- [ ] `pageGeometry.expectNothingClipped` (shared clip step) and `localePath` helper
- [ ] locale parameters on the fixture steps listed in Pattern 1, and a set-password "submit invalid" step
- [ ] fi/sv (and the new en) tests in `contestant-entry-phone.spec.ts`, with the `preferred_locale` restore
- [ ] `apps/frontend/scripts/translation-review/*` and tests
- [ ] `passwordSuggestionShapes.ts` + `passwordSuggestions.test.ts`
- [ ] the gated screenshot project
- [ ] no framework install needed

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (A11Y-13 may change the password policy) | Keep `minimum_password_length = 8` on the server; any client relaxation keeps length ≥ 8 and the `username` rule; hosted settings only through `hosted-settings.json` |
| V3 Session Management | marginal | The per-locale tests rewrite the session cookie through `updateUser`; no token is written to files beyond the existing storage states |
| V4 Access Control | no | — |
| V5 Input Validation | yes (the returned review sheets are external input) | Strict UTF-8 decoding, known `id`s only, placeholder/tag parity, text-only writes, key-set invariance; messages rendered with `{@html}` stay behind `sanitizeHtml` |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Markup or script injected through a "corrected" string | Tampering / Elevation | HTML-tag parity refusal in apply + `translations.test.ts` + `sanitizeHtml` on `{@html}` paths |
| A sheet edited to rename or remove keys | Tampering | Key-set invariance check; unknown `id` refusal |
| Recording real passwords during the sitting | Information disclosure | Record shapes only (length, classes, symbol set); never paste a password into the findings or the test |
| Reviewer personal data in the repo | Information disclosure | Record roles and dates, not names or emails |

## Sources

### Primary (HIGH confidence)
- Codebase at `4be70b86a`: `Button.svelte`, `app.css`, `node_modules/daisyui/components/button.css` (5.8.2), `PasswordSetter.svelte`, `PasswordSaveForm.svelte`, `passwordValidation.ts` and tests, `contestant-entry-phone.spec.ts`, `pageGeometry.fixture.ts`, `contestantNominationEditor.fixture.ts`, `perm-contestant-nominations/locales.spec.ts`, `playwright.config.ts`, `visual-container.sh`, `visual-regression.spec.ts`, `translations.test.ts`, `_shared/mailTemplates.ts`, `(protected)/+layout.server.ts`, `schema/506-invitation-rpcs.sql`, `config.toml`
- `tests/e2e-runs/209-full-2/summary.json` (973/973, HEAD `ceb047ce1`)
- Planning: 206-CONTEXT, ROADMAP § Phase 206, REQUIREMENTS, `v2.16-OPERATOR-DECISIONS-2026-11-30.md`, the five todos, 200-04 and 201-06 SUMMARYs, `201-06-reads.md`, 178-UAT, 179-UAT, 202/203/205 VALIDATION/VERIFICATION, 208-07/208-06 SUMMARYs, `209-OPERATOR-DECISIONS.md`, 209 EXECUTOR-BRIEF, the 179.1 approved-strings script and JSONs

### Secondary (MEDIUM confidence)
- [Apple Password Rules Validation Tool](https://developer.apple.com/password-rules): `passwordrules` syntax
- [Scott Brady: the HTML passwordrules attribute](https://scottbrady.io/authentication/perfecting-the-password-field-with-the-html-passwordrules-attribute): one report of a Chrome suggestion failing a policy
- [Mozilla bug 1559986](https://bugzilla.mozilla.org/show_bug.cgi?id=1559986) (search snippet: symbols in generated passwords, Firefox 113)

### Tertiary (LOW confidence)
- [Mozilla bug 1548393](https://bugzilla.mozilla.org/show_bug.cgi?id=1548393) (search snippet: Firefox's generator modelled on Chromium's 15-character format)
- [Google blog: Chrome Password Manager](https://blog.google/products/chrome/chrome-password-manager/) (symbols when a site requires them)
- [Google Chrome help: Generate a password](https://support.google.com/chrome/answer/7570435?hl=en)
- [WICG discourse on password restriction attributes](https://discourse.wicg.io/t/add-password-restriction-attributes-to-input-type-password/4767)
- The session could not reach dxr.mozilla.org, searchfox.org or bugzilla.mozilla.org directly, nor the GitHub API, so the generator source code was not read.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (no new dependency; versions read from the tree)
- Architecture: HIGH (existing fixtures, projects and guards)
- Button wrapping: MEDIUM (CSS analysis; the red-first tests settle it)
- Pitfalls: HIGH (each found in the code)
- Browser password shapes: LOW (the sitting records them by design)

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (stable codebase; re-check the browser shapes at the sitting)
