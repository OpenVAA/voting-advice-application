# Phase 206: Candidate Flow Sign-off — Language, Fit and Accessibility - Pattern Map

**Mapped:** 2026-12-05 (tree at `7323cd514`)
**Files analyzed:** 22 (new or modified, including conditional ones and planning artefacts)
**Analogs found:** 21 / 22

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `tests/tests/fixtures/shared/pageGeometry.fixture.ts` (add `expectNothingClipped`) | test fixture | transform (DOM geometry read) | its own `expectNoHorizontalOverflow` (lines 57-89) + `contestantNominationEditor.fixture.ts` `expectNothingClipped` (lines 568-582) | exact |
| `tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts` (delegate clip step) | test fixture | transform | itself, lines 568-582 | exact |
| `tests/tests/utils/localePath.ts` (new) | utility | transform | `tests/tests/utils/phoneViewports.ts`; the inline ternary in `contestantRegisterPage.fixture.ts:165` | exact |
| Contestant page fixtures gaining a `locale` parameter (login, register, forgot-password, email-sent, set-password gate, password reset, IdP error, profile, preview, questions overview / question / all) | test fixture | request-response (page.goto + assert) | `contestantRegisterPage.open(locale)` (lines 159-167), `contestantNominationsPage.openInLocale` (lines 176-186) | exact |
| `tests/tests/specs/contestant/contestant-entry-phone.spec.ts` (fi/sv @320, new en screens, locale restore) | test (E2E spec) | request-response | itself + `tests/tests/specs/perm/perm-contestant-nominations/locales.spec.ts` | exact |
| `tests/tests/utils/supabaseAdminClient.ts` (preferred-locale read/restore step) | test utility (admin client) | CRUD | `setPassword` (lines 1060-1075) + `candidate-mail.spec.ts` lines 136-140, 199, 216-221 | exact |
| `tests/playwright.config.ts` (gated `translation-review-shots` project; entry-phone docblock) | config | — | `visual-regression` block (lines 409-419); `contestant-entry-phone` block (lines 832-843) | exact |
| `tests/tests/specs/review/translation-review-shots.spec.ts` (new, opt-in) | test (E2E, artefact producer) | file-I/O | `tests/tests/specs/visual/visual-regression.spec.ts` + `contestant-entry-phone.spec.ts` | role-match |
| `apps/frontend/scripts/translation-review/exportReviewSheets.ts` | script (CLI) | batch / file-I/O | `apps/frontend/tools/editTranslations/editTranslations.ts` (`--export`) + `src/lib/i18n/utils/messageCatalog.ts` | exact |
| `apps/frontend/scripts/translation-review/applyReviewSheets.ts` | script (CLI) | batch / file-I/O (write) | `editTranslations.ts` `importTranslations` (lines 122-160); `179.1-approved-strings.mjs` (refusal + exit codes) | role-match |
| `apps/frontend/scripts/translation-review/csv.ts` | utility | transform | none in repo (RFC 4180); `editTranslations.ts` TSV reader is the nearest | partial |
| `apps/frontend/scripts/translation-review/keyUsage.ts` | utility | transform (source scan) | `apps/docs/scripts/generate-route-map.ts` (`parseSegment`, glob walk) + `editTranslations.ts` `replaceKeys` regex over `t('…')` | role-match |
| `apps/frontend/scripts/translation-review/*.test.ts` | test (unit) | — | `apps/docs/scripts/generate-route-map.test.ts` (mkdtemp sandbox) + `translations.test.ts` | exact |
| `apps/frontend/package.json` (script entries) and `apps/frontend/tsconfig.json` (`files`) | config | — | `"paraglide:compile": "tsx scripts/compile-paraglide.ts"`; tsconfig `files` lists `scripts/compile-paraglide.ts` | exact |
| `apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts` (new data) + `passwordSuggestions.test.ts` | test (unit) + data module | transform | `passwordValidation.test.ts` | exact |
| `apps/frontend/src/lib/components/button/Button.svelte` (conditional, only if red tests show a word/shrink clip) | component | — | itself, lines 103-125 (`classes`) and 160-180 (`labelClass`) | exact |
| `apps/frontend/src/lib/components/button/buttonWrap.test.ts` (conditional) | test (unit, class rule) | — | `apps/frontend/src/lib/components/labelWrap.test.ts` + `Button.svelte.test.ts` `render()` | exact |
| `apps/frontend/src/lib/i18n/tests/translations.test.ts` (conditional allowlist entry) | test (unit) | — | `SAME_AS_BASE_LOCALE` (line 151ff) | exact |
| `apps/frontend/messages/{fi,sv}/*.json`, `apps/supabase/supabase/functions/_shared/mailTemplates.ts`, `179.1-*-approved-strings.json` (written by apply at the checkpoint) | data | file-I/O | guarded by `translations.test.ts`, `mailTemplates.test.ts`, `179.1-approved-strings.mjs` | exact |
| `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/*.png` (regenerated) | test baseline | file-I/O | `tests/scripts/visual-container.sh --update-snapshots-all` | exact |
| `206-WALK.md`, `206-FINDINGS.md`, `206-review/README.md` (+ `fi.csv`, `sv.csv`, JSON twins, `shots/`) | planning artefacts | — | `.planning/phases/178-sign-in-email-code-registration/178-UAT.md`; `209-OPERATOR-DECISIONS.md`; `201-06-reads.md` | role-match |
| Red-plant script for the clip step (evidence) | evidence script | — | `.planning/workstreams/contestant-production/phases/201-nomination-editor-integrity/evidence/201-06-red.py` | exact |

## Pattern Assignments

### `tests/tests/fixtures/shared/pageGeometry.fixture.ts` (fixture, DOM geometry)

**Analog:** the file itself plus the editor's clip step.

**Docblock "Surface" list** (lines 6-14) — add one line for the new step, keep the rigidity contract sentence:
```ts
 * Surface:
 *  - expectNoHorizontalOverflow()          — the document is no wider than its viewport.
 *  ...
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
```

**Polling + offender-naming pattern to copy** (lines 62-89): `expect.poll(() => page.evaluate(fn, arg), { message, timeout: TIMEOUTS.page }).toEqual(clean)`, with offenders described as `<tag data-testid="…" class="…"> … text "…"` and capped by `MAX_NAMED_ELEMENTS` (line 33).
```ts
async expectNoHorizontalOverflow(): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate((maxNamed) => {
          const root = document.documentElement;
          ...
                const testId = element.getAttribute('data-testid');
                const classes = (element.getAttribute('class') ?? '').trim().slice(0, 90);
                const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
          ...
        }, MAX_NAMED_ELEMENTS),
      { message: 'the document must not be wider than its viewport', timeout: TIMEOUTS.page }
    )
    .toEqual({ overflow: 0, beyondViewport: [] });
},
```

**The clip check to generalise** (`contestantNominationEditor.fixture.ts` lines 568-582):
```ts
async expectNothingClipped(): Promise<void> {
  const findings = await page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body;
    const clipped = [...main.querySelectorAll<HTMLElement>('h1, h2, h3, p, legend, label, li')]
      .filter((element) => element.offsetParent !== null && element.scrollWidth > element.clientWidth + 1)
      .map((element) => `${element.tagName.toLowerCase()}: ${(element.textContent ?? '').trim().slice(0, 60)}`);
    const heading = main.querySelector('h1');
    const right = heading ? heading.getBoundingClientRect().right : 0;
    return { clipped, headingOutside: right > window.innerWidth + 1 };
  });
  expect(findings.clipped, 'elements whose text is wider than their box').toEqual([]);
  expect(findings.headingOutside, 'the first-level heading lies within the viewport').toBe(false);
},
```
Extend per RESEARCH Pattern 2: wider selector list (`dt, dd, summary, button, a, [role=button]`, the label `div` of `.btn`), scope `main` or an open `dialog[open]`, skip `sr-only`, add the text-node `Range.getClientRects()` test against the viewport and the nearest ancestor whose `overflow-x` is not `visible`, and name offenders as `tag[data-testid]: first 60 chars`. Keep the h1-inside-viewport assertion so `locales.spec.ts` keeps its meaning.

**Fixture registration:** compositions that expose it as a fixture (`perm-contestant-nominations.ts` lines 92 and 121) need no change; `contestant-entry-phone.spec.ts` calls `createPageGeometry(page)` directly.

---

### `tests/tests/fixtures/contestant/contestantNominationEditor.fixture.ts` (thin delegate)

Replace the body at lines 571-582 with a call to `createPageGeometry(page).expectNothingClipped()` (the fixture already sits next to `pageGeometry`; `contestantSetPasswordGate.fixture.ts` line 37 shows the import form `import { createPageGeometry } from '../shared/pageGeometry.fixture';`). Keep the Surface line 64 and the method name so `locales.spec.ts` (lines 67, 75, 87, 95, 100, 107) keeps its 6 titles and counts.

---

### `tests/tests/utils/localePath.ts` (new utility)

**Analog:** `tests/tests/utils/phoneViewports.ts` (file docblock + TSDoc'd exported function, no imports beyond what it needs).

**The expression it replaces** (duplicated in 8 fixtures: `adminLoginPage.fixture.ts:100`, `contestantLoginPage.fixture.ts:383`, `contestantRegisterPage.fixture.ts:165`, and five voter fixtures):
```ts
// contestantLoginPage.fixture.ts:381-387
async openSignIn({ redirectTo, locale = 'en' }: { redirectTo?: string; locale?: string } = {}): Promise<void> {
  // The route holds no locale segment: the base locale `en` is served with no prefix, any other under `/<locale>`.
  const address = (locale === 'en' ? '' : `/${locale}`) + buildRoute({ route: 'ContestantAppLoginEmail', locale });
```
**TSDoc style to copy** (`phoneViewports.ts` lines 19-24):
```ts
/**
 * The options a phone-width `describe` hands to `test.use`.
 * @param viewport - The phone size.
 * @returns The viewport, with `isMobile` and `hasTouch` set.
 */
export function phoneUse(viewport: PhoneViewport): { ... }
```
A unit test beside it, if wanted, follows `tests/tests/utils/buildRoute.test.ts` (same folder, collected by `tests/vitest.config.ts`).

---

### Contestant page fixtures gaining `locale` (fixture, request-response)

**Analog for the open step:** `contestantRegisterPage.fixture.ts` lines 159-167:
```ts
/**
 * Navigate to the registration screen and wait until it is shown.
 *
 * @param locale - The locale to open it in. The base locale, English, is served without a prefix and every other under `/<locale>`.
 */
async open(locale = 'en'): Promise<void> {
  await page.goto((locale === 'en' ? '' : `/${locale}`) + buildRoute({ route: 'ContestantAppRegister', locale }));
  await expect(page.getByTestId(ids.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
},
```
**Analog for waiting on the locale** (`contestantNominationsPage.fixture.ts` lines 180-186; same shape in `contestantNominationEditor.openStepInLocale` lines 555-566):
```ts
async openInLocale(entity: EntityGrantTarget, locale: string): Promise<void> {
  await page.goto(`/${locale}${await viewPath(entity)}`);
  await expect(container).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.lang), { timeout: TIMEOUTS.page })
    .toBe(locale);
},
```
**Hard-coded `'en'` sites to thread `locale` through** (verified by grep at `7323cd514`):

| Fixture | Line(s) | Site |
|---|---|---|
| `contestantLoginPage.fixture.ts` | 206-208 | `openEntryDirectly` → `buildRoute({ route: 'ContestantAppLogin', locale: 'en' })` |
| `contestantLoginPage.fixture.ts` | 456-457, 463-469 | `forgotPasswordPath` asserted for en (two steps incl. `followNoPasswordYet`) |
| `contestantRegisterPage.fixture.ts` | 675 | `forgotPasswordPath` asserted for en |
| `contestantForgotPasswordPage.fixture.ts` | 48-49 | `open()` |
| `contestantEmailSentPage.fixture.ts` | 103-104, 195 | `openDirectly()`, help-link path |
| `contestantPasswordResetPage.fixture.ts` | 48-49 | `openDirectly()` |
| `contestantIdentityProviderError.fixture.ts` | 41-42, 82, 93, 114 | `open(code)` and three link-path assertions |
| `contestantSetPasswordGate.fixture.ts` | 63-66 | `open()` → `ContestantAppHome` |
| `contestantProfilePage.fixture.ts` | 205-206 | `open()` → `buildEntityLessRoute({ route: 'ContestantAppProfile', locale: 'en' })` |
| `contestantPreviewPage.fixture.ts` | 61-62 | `open()` |
| `contestantQuestionsOverviewPage.fixture.ts` | 98-101 | `goToPage()` uses a literal `'/en/contestant/questions'` (not `buildRoute`; `/en/` prefix differs from the no-prefix base form used elsewhere — fix while threading) |
| `contestantQuestionsAllPage.fixture.ts` | 57-58 | `open()` |

Keep the default `locale = 'en'` so every existing caller and title stays byte-identical. Where a step asserts copy, read it with `messageOf(file, key, locale)` (`tests/tests/utils/messages.ts` lines 36-46) — see `contestantSetPasswordGate.expectTitle(locale)` lines 98-107 for the per-locale assertion form.

**The set-password invalid submit (screen 10b) needs no new action:** `contestantSetPasswordGate.submit(password, confirmation)` (lines 130-135) already types and presses; the field error is asserted with `contestantPasswordSetter.expectFieldError('password')` (`contestantPasswordSetter.fixture.ts` line 54). Add only a geometry assertion on that error element (`testIds.shared.account.passwordSetter.passwordError`, line 25 of that fixture) through `pageGeometry.expectShowsWholeText` / the new clip step.

---

### `tests/tests/specs/contestant/contestant-entry-phone.spec.ts` (E2E spec)

**Analog:** itself (structure) and `perm-contestant-nominations/locales.spec.ts` (locale loop).

**Existing describe-per-width/session shape** (lines 119-242) — keep untouched so the 28 titles stay byte-identical:
```ts
for (const viewport of PHONE_VIEWPORTS) {
  const width = viewport.width;
  test.describe(`signed out, ${width}px wide`, () => {
    test.use(phoneUse(viewport));
    test(`phone ${width}: the login screen does not overflow`, async ({ page }) => {
      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.expectEntryShown();
      await createPageGeometry(page).expectNoHorizontalOverflow();
    });
```
**Locale loop to add** (pattern from `locales.spec.ts` lines 27-28, 45-53):
```ts
const LOCALES = ['da', 'et', 'fi', 'fr', 'lb', 'sv'] as const;   // here: ['fi', 'sv'] at NARROW_PHONE
test.describe('…, at 320 px', () => {
  test.use(phoneUse(NARROW_PHONE));
  for (const locale of LOCALES) {
    test(`locales: … fit 320 px in ${locale}`, async (...) => { ... });
  }
});
```
New titles must be distinct from the existing `phone ${width}: …` ones (e.g. `phone 320 in ${locale}: …`).

**Hooks to extend, not replace** (lines 102-117): `beforeAll` seeds codes, `afterAll` asserts leftovers with `expect(await …leftovers()).toEqual({ invitations: 0, users: 0 })`. Add the `preferred_locale` restore for `TEST_CANDIDATE_EMAIL` and `TEST_PASSWORDLESS_EMAIL` in `afterAll` and assert it, in the same hard-assertion style.

**Server-load sentence of the header** (line 20, "Each code is checked twice…") and the project docblock in `playwright.config.ts` line 832 must be updated to the new counts (fi/sv add one check per code each). Spec-header hygiene: describe what is measured; at most "see phase 206".

**`continueWithCode` helper** (lines 92-100) calls `registerPage.open()` with no locale — give it a `locale` parameter.

---

### `tests/tests/utils/supabaseAdminClient.ts` (admin client: preferred-locale step)

**Analog:** `setPassword` (lines 1060-1075):
```ts
/**
 * Set a user's password by email address.
 * ...
 * @throws Error if the users cannot be listed, if the user is not found or if the update fails
 */
async setPassword(email: string, password: string): Promise<void> {
  const user = await this.findAuthUser(email, 'setPassword');
  if (!user) throw new Error(`setPassword: no user found with email ${email}`);

  const { error } = await this.client.auth.admin.updateUserById(user.id, { password });
  if (error) throw new Error(`setPassword: updateUser failed: ${error.message}`);
}
```
**The metadata write/read it needs** (`candidate-mail.spec.ts` lines 136-140 and 216-221):
```ts
const { data, error } = await service.auth.admin.getUserById(userId);
...
const { error } = await service.auth.admin.updateUserById(userIds[role], {
  user_metadata: { preferred_locale: stored[role] }
});
```
Read the seeded value first (`beforeAll`), restore it in `afterAll`. Note `updateUserById` with `user_metadata` merges keys in GoTrue; restoring `null` vs absent should be asserted as the seeded shape. The write side is `routes/contestant/(protected)/+layout.server.ts` stage 3 (docblock line 8).

---

### `tests/playwright.config.ts` (gated screenshot project)

**Analog:** `visual-regression` (lines 409-419):
```ts
...(process.env.PLAYWRIGHT_VISUAL
  ? [
      {
        name: 'visual-regression',
        testDir: './tests/specs/visual',
        use: { ...devices['Desktop Chrome'] },
        dependencies: ['data-setup-base', 'auth-setup']
      }
    ]
  : []),
```
Gate `translation-review-shots` the same way on its own variable; its `testDir` (`./tests/specs/review`) must not be matched by any default project (the visual spec relies on "no project includes the specs/visual/ directory"). Add it to the OPT-IN list in the docblock near line 1097 and to the comment at line 407. The leaf derivation (line 974) already handles env-gated projects. Dependencies: `data-setup-base`, `auth-setup`, `data-setup-passwordless-session` (the sessions the fit screens use; see `contestant-entry-phone` block lines 834-843).

---

### `tests/tests/specs/review/translation-review-shots.spec.ts` (opt-in, artefact producer)

**Analog:** `visual-regression.spec.ts` for gating/header and per-screen captures; `contestant-entry-phone.spec.ts` for reaching the states.
- Header form: visual spec lines 1-10 (what it captures, how it is run: `PLAYWRIGHT_VISUAL=1 npx playwright test -c tests/playwright.config.ts --project=visual-regression`).
- Viewport: `test.use(phoneUse(COMMON_PHONE))` (visual spec imports `COMMON_PHONE, phoneUse` from `../../utils/phoneViewports`).
- Write with `page.screenshot({ path: testInfo.outputPath('<nn>-<screen>.png'), fullPage: true })`, not `toHaveScreenshot` (these are not baselines). Reuse the same page-object steps the fit spec uses. Must also leave its own seeded rows clean if it seeds codes (copy the `beforeAll`/`afterAll` of the fit spec with a distinct address prefix, or reach only screens that need no seeding).
- Label-box width measurement for the sheet's "width limit" README number is taken here (RESEARCH § Key → screen mapping), via `locator.evaluate(el => el.getBoundingClientRect().width)`.

---

### `apps/frontend/scripts/translation-review/exportReviewSheets.ts` (CLI script, batch export)

**Analog:** `apps/frontend/tools/editTranslations/editTranslations.ts` (the project's existing catalogue export/import tool).

**Path constants** (lines 36-47):
```ts
const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(TOOL_DIR, '..', '..');
const MESSAGES_DIR = path.join(FRONTEND_DIR, 'messages');
const INLANG_SETTINGS = path.join(FRONTEND_DIR, 'project.inlang', 'settings.json');
...
const ENCODING = 'utf8';
```
Unlike `editTranslations.ts` (which calls `await main()` at top level, line 49, so it cannot be imported by a test), guard the CLI entry with the docs scripts' `isMainModule` (`apps/docs/scripts/utils/cli.ts`):
```ts
export function isMainModule(importMetaUrl: string): boolean {
  const entry = process.argv[1];
  return entry !== undefined && path.resolve(entry) === fileURLToPath(importMetaUrl);
}
...
if (isMainModule(import.meta.url)) {
  generateRouteMap().catch((error) => {
    console.error('Error generating route map:', error);
    process.exit(1);
  });
}
```
(`generate-route-map.ts` lines 158-163; copy the helper locally — the docs package is not a frontend dependency.)

**Catalogue reading — reuse, do not re-implement** (`apps/frontend/src/lib/i18n/utils/messageCatalog.ts`, node built-ins only, relative-import safe for `tsx`):
- `collectStrings(node, key, out)` (lines 82-96): every leaf string, plural variants keyed `key#0/count=1` — exactly the "plural variants counted separately" inventory unit.
- `flattenMessageKeys` (lines 14-17), `getPlaceholders` (35-37), `getHtmlTags` (43-45), `isVariantMessage` (52-60), `readLocaleCatalog` (116-128).
Import by relative path (`../../src/lib/i18n/utils/messageCatalog.ts`): `#lib` aliases are not resolved by `tsx` (module docblock lines 4-6).

**Mail sentences:** import the constants by relative path with the `.ts` extension, as `mailTemplates.test.ts` does (line 9-28):
```ts
import { ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES, ADDRESS_CONFIRMATION_MAIL_TEMPLATES, DEFAULT_APP_NAMES,
  RECOVERY_MAIL_TEMPLATES, REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES, SIGN_IN_MAIL_TEMPLATES } from './mailTemplates.ts';
```
From `apps/frontend/scripts/translation-review/` the path is `../../../supabase/supabase/functions/_shared/mailTemplates.ts`. Shapes: `MailSentences` (5 parts, lines 51-60, 104-106), `NoticeSentences` (line 276), `RequestOutcomeSentences` (lines 319-342).

**208+ draft rows:** `git show a79b22bff:<file>` vs HEAD, per RESEARCH § inventory.

---

### `apps/frontend/scripts/translation-review/applyReviewSheets.ts` (CLI script, guarded write)

**Analog for the write:** `editTranslations.ts` `importTranslations` (lines 122-160) — stage every file's new content in a map first so one error cancels the whole write:
```ts
/** Stored contents to write so that the whole transaction can be cancelled by errors */
const fileContents: { [path: string]: string } = {};
```
**Analog for refusals and exit codes:** `.planning/phases/179.1-review-fixes-access-database-rules-contestant-app/179.1-approved-strings.mjs` header (lines 2-13): one line per mismatch, exit 1 on any mismatch, exit 2 when it cannot decide ("a check that cannot look refuses"). Apply that contract: stale `current`, unknown `id`, placeholder/tag change (compare `getPlaceholders`/`getHtmlTags` against en, as `translations.test.ts` does), key-set change, non-unique mail literal.
**Write format:** `JSON.stringify(tree, null, 2) + '\n'` then prettier on touched files (`apps/frontend/messages` is prettier-checked).
**Post-apply guards (the plan's verify block):** `translations.test.ts` (incl. `SAME_AS_BASE_LOCALE`, lines 151ff and 739-768), `mailTemplates.test.ts` (holds `DEFAULT_APP_NAMES` equal to `dynamic.appName`, its `MESSAGES` URL at line 40), and `node .planning/phases/179.1-…/179.1-approved-strings.mjs <files>`.

---

### `apps/frontend/scripts/translation-review/csv.ts` (utility)

**No direct analog** (the repo has no CSV reader; `editTranslations.ts` uses TSV with JSON-encoded cells, line 19). Use RESEARCH § Sheet format: UTF-8 BOM, CRLF, RFC 4180, delimiter detected from the header (`,` or `;`), `new TextDecoder('utf-8', { fatal: true })`. Hold it with round-trip tests.

---

### `apps/frontend/scripts/translation-review/keyUsage.ts` (utility, source scan)

**Analog for route-path derivation:** `apps/docs/scripts/generate-route-map.ts` `parseSegment` (lines 90-102) — strip `(group)` segments, keep `[param]`:
```ts
if (segment.startsWith('[') && segment.endsWith(']')) return { name: segment, type: 'param' };
if (segment.startsWith('(') && segment.endsWith(')')) return { name: segment.slice(1, -1), type: 'group' };
```
**Analog for key-literal scanning:** `editTranslations.ts` `replaceKeys` (lines 91-95) regex over `t('…')`, and its `getFiles(INPUT_DIR)` walk (line 100). Widen to any `'namespace.key'` literal (so `passwordValidation.ts` `message:` fields, lines 67-93, are found) and resolve the 9 template-literal prefixes as RESEARCH § Key → screen mapping lists. Walk with `readdirSync(..., { withFileTypes: true })` skipping `paraglide`, as `labelWrap.test.ts` `sourceFiles` does (lines 30-36).

---

### `apps/frontend/scripts/translation-review/*.test.ts` (unit tests)

**Analog:** `apps/docs/scripts/generate-route-map.test.ts` (whole file, 27 lines) — real filesystem in a temp sandbox:
```ts
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
let root: string;
beforeEach(async () => { root = await mkdtemp(path.join(tmpdir(), 'docs-routes-')); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
```
Pass `messagesDir` / `outputDir` as options (as `generateRouteMap({ outputDir })` does, lines 22-24) so tests never touch the real catalogues. `apps/frontend/vitest.config.ts` has no `include` limit, so `scripts/**/*.test.ts` is collected by `yarn workspace @openvaa/frontend test:unit`; jsdom is the default environment (`environment: 'jsdom'`) — add `// @vitest-environment node` at the top of these files if `TextDecoder({ fatal: true })` or fs behave differently under jsdom.

---

### `apps/frontend/package.json` + `apps/frontend/tsconfig.json`

- Script entry analog: `"paraglide:compile": "tsx scripts/compile-paraglide.ts"` (package.json line 15) → e.g. `"translation-review:export": "tsx scripts/translation-review/exportReviewSheets.ts"`.
- **Typecheck coverage:** `tsconfig.json` `include` is `["src", "tests", "vite.config.ts"]` and scripts are listed one by one under `files` (`"scripts/compile-paraglide.ts"`). New script and test files must be added to `files` (or a `scripts/translation-review` include) or `svelte-check` never sees them.
- Note `scripts/assert-unit-test-coverage.mjs` checks workspaces' unit-test wiring; run it after adding tests.

---

### `apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts` + `passwordSuggestions.test.ts`

**Analog:** `passwordValidation.test.ts` (lines 1-12, 14-36):
```ts
import { describe, expect, test } from 'vitest';
import { validatePasswordDetails } from './passwordValidation';

function isValidPassword(password: string, username?: string): boolean {
  return validatePasswordDetails(password, username).status;
}

describe('validatePasswordDetails status', () => {
  test('Should return false for a password without symbols', () => {
    expect(isValidPassword('NoSymbolsHere123')).toBe(false);
  });
```
Rule semantics the witness must respect (`passwordValidation.ts` lines 62-99): `symbol` = any non-letter non-digit (`-` counts); `username` is enforced and case-insensitive; `repetition` (4 in a row) is not enforced but keep the witness free of runs anyway; `minPasswordLength = 8` (line 1). Relative import without extension, as the sibling test does. Data module exports TSDoc'd `SuggestionShape` interface and `RECORDED_SHAPES` (RESEARCH § Harness design). The `passwordrules` derivation it must stay consistent with: `PasswordSetter.svelte:112` (quoted in RESEARCH § Code Examples), asserted by `PasswordSetter.svelte.test.ts`.

---

### `apps/frontend/src/lib/components/button/Button.svelte` (conditional)

Only if the red 320 px tests show a single-word clip or a shrink overflow. Change sites:
- Root classes (line 104): `'btn group relative flex flex-nowrap min-h-touch min-w-touch h-auto items-center gap-y-6 gap-x-6'` → add `max-w-full` (keep `flex-nowrap`).
- `labelClass` (lines 160-180): base `cn('first-letter:uppercase', DISABLED_TEXT_CLASS)` → add `min-w-0 [overflow-wrap:anywhere]`.
Do not touch `.btn { hyphens-none }` in `app.css`. Component-wide `role="button"` on the `<a>` branch (line ~190) is a gap-round ruling (P201 row 10), not this phase's agent work.

### `apps/frontend/src/lib/components/button/buttonWrap.test.ts` (conditional)

**Analog:** `labelWrap.test.ts` (whole file): a header that says a DOM without layout cannot show wrapping and the E2E page-width checks do; the test holds the class rule itself. For a mounted check, copy `Button.svelte.test.ts` `render()` (lines 24-35) with the `getComponentContext` mock (lines 11-13):
```ts
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));
const { Button } = await import('.');
```

---

### `translations.test.ts` allowlist (conditional, Pitfall 5)

Entry shape (line 151ff):
```ts
{ locale: 'fr', file: 'common.json', key: 'common.openVAA', value: 'OpenVAA', reason: 'a proper name' },
```
Add only with the reviewer's confirmation; the reverse test (lines 761-768) fails stale entries.

---

### Visual baselines (D-78)

No code to write. `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/206-visual-rebaseline --update-snapshots-all`, then a verify run. Note the visual spec docblock (lines 20-24) still says `yarn db:reset && yarn db:seed --template e2e/base` and omits `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2` for the host server; RESEARCH Pitfall 6 / Open Question 2. If the prerequisites are corrected, edit that docblock (or the script header) — it is the single source the spec points to. Also: the config comment at line 1097 calls visual-regression "a BLOCKING job in .github/workflows/main.yaml" while RESEARCH found no workflow hit — verify before relying on either.

---

### Planning artefacts: `206-WALK.md`, `206-FINDINGS.md`, `206-review/README.md`

- **Walk script analog:** `.planning/phases/178-sign-in-email-code-registration/178-UAT.md` — front matter (`status`, `phase`, `source`, `started`, `updated`) and one `### N. <step>` block per row with `expected:` and `result: [pending]`. D-75 wants a table/checklist with step, expected, pass/fail, note; keep the 178 numbered-heading shape or a table, but carry each row's source (e.g. "178 UAT 6", "P201 row 8") as in RESEARCH § Walk script.
- **Rulings as explicit questions:** follow `209-OPERATOR-DECISIONS.md` entry shape — decision, alternative, why, how to reverse — with "recommended answer" in place of "decided".
- **Findings record analog:** `201-06-reads.md` (sections per assertion/run, exact command lines with the `flock "$HOME/.openvaa-e2e-v2.lock"` form, "CARRY:" lines). Top of file records reader, browser, OS, versions (D-76); reviewer record states roles and dates, never names.
- **Red plant for the clip step:** copy `201-06-red.py` (asserts each `old` occurs exactly once, applies, restored by a `trap` in the run command) — its `white-space: nowrap !important` plant on `main *` is exactly the SC1-e control.

## Shared Patterns

### Rigidity contract (all E2E fixtures and specs)
**Source:** `pageGeometry.fixture.ts` line 14; `contestant-entry-phone.spec.ts` line 22
```
Rigidity contract: hard assertions only, no soft assertion, no try/catch around an expectation, no fixed wait, and no locator: every element is reached through a page object or the geometry fixture.
```
**Apply to:** every changed fixture step, the extended spec and the screenshot spec.

### Reading copy from the catalogue, never hard-coded fi/sv text
**Source:** `tests/tests/utils/messages.ts` lines 36-41 (`messageOf(file, key, locale = 'en')`); usage `contestantSetPasswordGate.fixture.ts` lines 103-107.
**Apply to:** any fi/sv assertion, so a native reviewer's correction never breaks a test.

### Locale URL + `lang` poll
**Source:** `contestantRegisterPage.fixture.ts:165`, `contestantNominationsPage.fixture.ts:180-186`.
**Apply to:** every open step that gains `locale`.

### Catalogue structure helpers
**Source:** `apps/frontend/src/lib/i18n/utils/messageCatalog.ts`
**Apply to:** export, apply, and their tests (one definition of "leaf", "placeholder", "tag").

### Comment hygiene
**Source:** CLAUDE.md § Comment Hygiene; `yarn assert:comment-hygiene`.
**Apply to:** every file under `apps/` and `tests/` touched here — no `D-7x`, no `.planning/` paths, no plan numbers; at most "see phase 206". Planning artefacts are exempt.

### TSDoc on exported symbols
**Source:** `phoneViewports.ts`, `pageGeometry.fixture.ts`, `supabaseAdminClient.setPassword`.
**Apply to:** `localePath`, `expectNothingClipped`, the admin-client step, `SuggestionShape`/`RECORDED_SHAPES`, every exported script function.

### Targeted E2E run form (per plan)
**Source:** `201-06-reads.md` green-run line; RESEARCH § Project Constraints.
```
flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>'
```
**Apply to:** `contestant-entry-phone`, `perm-contestant-nominations` (when `expectNothingClipped` moves), `contestant-entry-scan` / `contestant-a11y-scan` (if `Button` changes). Baselines from `209-full-2`: entry-phone 28, perm-contestant-nominations 164, entry-scan 45, a11y-scan 41.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `apps/frontend/scripts/translation-review/csv.ts` | utility | transform | The repository has no CSV reader or writer; `editTranslations.ts` uses TSV with JSON cells. Use RESEARCH § Sheet format and hold it with round-trip tests. |

## Metadata

**Analog search scope:** `tests/tests/{fixtures,specs,utils}`, `tests/playwright.config.ts`, `apps/frontend/{scripts,tools,src/lib/i18n,src/lib/utils/password-validation,src/lib/components}`, `apps/docs/scripts`, `apps/supabase/supabase/functions/_shared`, `scripts/`, `.planning/phases/{178,179.1}`, `.planning/workstreams/contestant-production/phases/{197,201,209}`
**Files scanned:** ~45
**Pattern extraction date:** 2026-12-05
