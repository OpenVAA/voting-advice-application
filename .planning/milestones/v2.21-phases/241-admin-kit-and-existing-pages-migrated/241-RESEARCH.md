# Phase 241: Admin Kit and Existing Pages Migrated - Research

**Researched:** 2026-12-13
**Domain:** Svelte 5 component kit (native HTML + DaisyUI 5 + Tailwind 4) for the Admin App, jsdom unit axe tests, a static markup guard, a Playwright axe project in two colour schemes
**Confidence:** HIGH (everything below was read on the tree at `b845ea2d1`, except the items in the Assumptions Log)

## Summary

There is nothing to install and nothing to choose: the UI-SPEC (approved, revision 1) fixes the kit's anatomy, and Phase 240 fixed "no library". What the planner needs is the plumbing around it, and the tree already has every piece. Unit tests mount Svelte 5 components with `mount`/`flushSync` from `svelte` in **jsdom** (vitest 4-era config at `apps/frontend/vitest.config.ts`, `conditions: ['browser']`), with **no** `@testing-library`; the axe helper is `expectNoAxeViolations` (`apps/frontend/src/lib/testing/axe.ts`, WCAG 2.1 A/AA tags, `color-contrast` off). `<dialog>` is polyfilled by `polyfillDialogs()` / `pressEscape()` in `lib/components/modal/dialogPlatform.testUtils.ts`; contexts are faked with `vi.mock('#lib/contexts/app/index.ts', …)` and `vi.mock('#lib/contexts/component/index.ts', …)` (the shared `Modal` reads the component context). No admin test calls `expectNoAxeViolations` yet; the three users are ranking components and `EntityDetails`.

E2E dark scheme is not a toggle: `declareLightAndDarkScans` (`tests/tests/utils/themedAxeScans.ts`) declares a light test and a twin under `test.use({ colorScheme: 'dark' })`, and the twin runs `assertDarkThemeApplied`, which reads the header's `nav-menu-toggle`. The two existing admin scan projects that drive pages (`admin-contestants`, `admin-nomination-review`) do not use the stored admin session: each spec mints its own admin persona under an address prefix, signs in through the form (`signInToAdminApp`), depends only on `data-setup-base`, and sits in `PERM_CHAIN_ANCHOR`. The project that *does* use the stored session (`admin-access`) hangs off the tail of the perm serial chain, so a `--project` run of it pulls the whole chain and takes roughly full-suite time. **That is the single most planning-relevant finding:** UI-SPEC U-08's ★ wording ("under the admin stored session of `data-setup-admin-auth`") would make every targeted run of the new axe project cost ~45 min on this host. The recommended wiring is the `admin-contestants` shape (own persona, `data-setup-base`, `PERM_CHAIN_ANCHOR`, inside the `PLAYWRIGHT_NO_A11Y` block), which keeps U-08's substance (one new project, seven protected pages × two schemes).

The KIT-03 check should be a standalone Node text guard in the house style of `scripts/assert-no-candidate-app-names.mjs` (fixture + `.violations` file + `--self-test` run inside every gate invocation), chained into root `lint:check`, not an ESLint rule: the frontend ESLint config is documented and measured to suffer the flat-config **REPLACE trap** for `no-restricted-syntax` and `no-restricted-imports` (a new block silently drops every inherited ban for its files), and `svelte/no-restricted-html-elements` (eslint-plugin-svelte 3.23.0) cannot exempt `<input type="hidden">`. The bundle re-measure is the `measure.mjs` script embedded in `240-AUDIT.md` § Measurement, run after a production build; because `t()` does `import * as m from '#lib/paraglide/messages.js'`, every message key ships in the voter closure, so the kit's new keys *will* change the voter closure bytes by the catalogue delta, exactly as UI-SPEC's bundle check anticipates.

**Primary recommendation:** Build the kit in three plans (messages + field/banner/empty/summary; dialogs; table), migrate pages in four plans grouped by the E2E project each serves, then one closing plan with the KIT-03 guard (seen failing), the `admin-a11y-scan` project (own persona, base-dataset wiring), `assert-a11y-scan-wiring.mjs` extension, bundle re-measure, skill update and the full run (expected 1028 + 14 + other phases' deltas).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Kit components (FormField, dialogs, banner, table…) | Browser / Client (Svelte components under `lib/admin/components/`) | Frontend Server (SSR renders them) | Presentational; no data access; admin-only directory keeps them out of voter chunks |
| Form submission, validation, refusals | Frontend Server (existing `+page.server.ts` actions) | API (`SupabaseAdminWriter`, Edge Functions) | Unchanged by this phase; the kit only displays field errors / banners the actions already return |
| Pagination and sort state | Frontend Server (URL query parsed by `listQuery.ts` / `queueQuery.ts`) | Browser (links) | Lists are server-paged (50/page); K9 is controlled, never sorts a page client-side (T-5) |
| Localized strings | Build (Paraglide compile of `messages/<locale>/*.json`) | Browser (`t()` lookup) | New namespaced `adminApp.kit.json`; every key reaches every bundle via `import * as m` |
| Theme colours / runtime branding | CDN/Static (`app.css` DaisyUI themes) | Browser (v2.20 runtime CSS variables) | Kit names semantic classes only (KIT-04) |
| KIT-03 markup check | Build / CI (`yarn lint:check`) | — | Static text guard over tracked files |
| Axe proof | Unit (jsdom, structure/names) + E2E (Chromium, contrast in both schemes) | — | jsdom cannot compute contrast (T-10) |

<user_constraints>
## User Constraints

There is **no `241-CONTEXT.md`** (non-interactive run). The locked inputs are those the approved UI-SPEC lists; copied here so the planner honours them.

### Locked Decisions
- Roadmap success criteria 1–4 of Phase 241 and requirements KIT-02, KIT-03, KIT-04, KIT-06 (`REQUIREMENTS.md`).
- **D4 (operator, 2026-12-12):** native HTML + DaisyUI; at most headless `bits-ui`, never its Dialog. **Phase 240 verdict: no library** (`240-AUDIT.md` § bits-ui decision). No `bits-ui` dependency, no ESLint import boundary unless a library is adopted (240 D-06).
- **D-03 (240):** shared `lib/components/**` and `lib/dynamic-components/**` stay unchanged; the kit composes them.
- **v2.20 ownership (STATE.md):** the Admin front page `R/+page.svelte`, `Header.svelte`, `Layout.svelte` and `adminApp.common.json` are v2.20's. Phase 241 does not edit them (P16: scanned only). New strings go in a namespaced kit file, never `adminApp.common.json`.
- **241-UI-SPEC.md (status: approved, revision 1)** is the visual and interaction contract: K1–K10 component contracts, P1–P17 page migration contracts, *Focal Action per Page*, *Copywriting Contract* (only `adminApp.contestants.actions.save` / `saveAgain` retexted, U-17), *Locator Contract* (every existing `data-testid` stays on the element with the same role), *Axe Scan Entries*, *Bundle check*.
- Proposals U-01 … U-17 are written into the contract at their ★ option; **U-18 and U-19 are recorded only** and are applied only after the operator confirms them.
- Standing rules (ROADMAP): cardinal E2E rule; targeted per-project runs within the phase (new tests red first), one complete full run at the phase's end judged against the last full run (`tests/e2e-runs/242-full`, 1028/1028) with summed deltas; a guard counts once seen failing; comment hygiene; context destructuring rule; all strings in 7 locales.
- **Wave B:** Phases 243 and 244 run in parallel on the same branch and the same local Supabase stack. Every E2E run is taken under `flock -o /tmp/claude-0/openvaa-stack.lock`. Phase 241 touches none of their files.

### Claude's Discretion
- Plan split, wave order, file layout inside each kit directory beyond the UI-SPEC's (`<Name>.svelte`, `.type.ts`, `index.ts`, `<Name>.svelte.test.ts`).
- How the KIT-03 check is implemented and seen failing (the UI-SPEC fixes *what* it refuses and that it runs in `yarn lint:check`).
- How the new E2E project obtains its admin session (see Pitfall 1: this research recommends deviating from U-08's "stored session" wording).

### Deferred Ideas (OUT OF SCOPE)
- New admin pages and the question editor (245–247); locale tabs; a row-actions overflow menu; a hard bundle budget gate (248); any change to shared `lib/components/**`; the front page, header, layout, `adminApp.common.json`; server-side sorting of the existing lists (U-01); retexting any label other than `actions.save` / `saveAgain` (U-18, U-19).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| KIT-02 | Kit: form field (label, hint, error), localized field, error summary, native `<dialog>` dialog + confirm dialog with type-to-confirm, persistent `aria-live` banner, empty state, pagination + sorting on `AdminTable`; each with a unit test including an axe check | § Unit test harness, § Code Examples (mount + axe + dialog polyfill + context mocks), Pitfalls 3–6 |
| KIT-03 | Existing Admin pages use the kit: no raw `btn`/`input`/`select` outside the kit, one select style, no hand-assembled dialog | § KIT-03 guard design, § Page → E2E project map, Pitfall 2 |
| KIT-04 | Semantic DaisyUI colours only; any external library importable only from `lib/admin/components/**` (lint-enforced) and adds nothing to voter chunks / global CSS | § Bundle re-measure, Pitfall 7 (U-13 vacuity vs criterion 3 wording), Pitfall 8 (REPLACE trap) |
| KIT-06 | E2E axe project scans every Admin page in light and dark with no violation | § New E2E project wiring, Pitfall 1, § Code Examples (scan entry) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E is cardinal.** No failing, flaky or did-not-run test; a void run (exit 8, `VOID-host-suspend.txt`) is not evidence. Within a phase: per-plan targeted runs (`tests/scripts/e2e-run.sh … --project <p>`, one project per run, the wrapper keeps only the last `--project`), new/rewritten tests red first then green, one targeted green run per affected project after the plan's last code commit; each plan records per-project test-count deltas and title pins against the last full run. The final plan (or verification) makes one complete full run.
- Host (user CLAUDE.md): `openvaa-stack-up` before any E2E/`yarn db:*`; `E2E_SLOW_HOST=1` is set (3 workers, 180 s per test); full run: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch` (~45–52 min here; `242-full` took 51.9 min).
- **Comment hygiene** for every comment under `apps/`, `tests/`, `scripts/`: no history narrative, no `.planning/` paths, plan numbers or `D-NN`, only bare `see phase N`; enforced in part by `yarn assert:comment-hygiene` (in `lint:check`).
- **Context destructuring rule:** destructure only stable references (`t`, `getRoute`); read reactive accessors as `ctx.X`. Kit components read no context except `t`.
- **WCAG 2.1 AA**; **TypeScript strict, no `any`**; **no hard-coded locale**; all user-facing strings localized in 7 locales.
- **Svelte warnings:** fix at source; an accepted one uses `// svelte-warning: accepted — <reason>`. `yarn workspace @openvaa/frontend check` runs svelte-check with `--fail-on-warnings`.
- **Results Navigation Invariant:** every dialog must be a native `<dialog>` (via `Modal`) so `viewTransition.ts` sees `dialog[open]`; the kit adds no `view-transition-name`.
- Code review checklist `.agents/code-review-checklist.md` applies.

## Standard Stack

No package is added. Versions as resolved in the tree (UI-SPEC, `node -p` on 2026-12-13): `svelte@5.57.1`, `@sveltejs/kit@3.4.0`, `daisyui@5.8.2`, `tailwindcss@4.3.3`, `axe-core@4.13.0` (frontend devDependency `~4.13.0`), `@axe-core/playwright@4.13.0`, `jsdom@^30.1.1`, `eslint-plugin-svelte@3.23.0`. [VERIFIED: tree `package.json` files and `node_modules/*/package.json`]

### Core (in-repo, reused unchanged)
| Module | Path | Purpose |
|---|---|---|
| `Button` | `#lib/components/button/index.ts` | Every action; `variant`, `color`, `href`, `type`, `loading`, `disabled`, `disabledReasonId`, `icon`, `...restProps` (id, `data-testid`) |
| `Modal` / `ModalContainer` | `#lib/components/modal/index.ts` | Native `<dialog>`, `showModal()`, `holdOpen`, `autofocusId`, `closeOnBackdropClick`, `openDialogs.ts` stack, Escape handling |
| `ButtonWithConfirmation` | `#lib/components/buttonWithConfirmation/index.ts` | Kept for the 6 inline row confirms only (`confirmationType="inline"`) |
| `RadioGroup` | `#lib/components/input/index.ts` | Radio lists on the LLM pages |
| `Icon` | `#lib/components/icon` | `info`, `check`, `warning`, `important`, `moveUp`, `moveDown`, `sort` |
| `concatClass`, `getUUID`, `cn` | `#lib/utils/components.ts` | Class merge (caller wins, tailwind-merge configured for the custom scales) |
| `expectNoAxeViolations` | `#lib/testing/axe.ts` | Unit axe gate |
| `polyfillDialogs`, `pressEscape` | `#lib/components/modal/dialogPlatform.testUtils.ts` | `<dialog>` in jsdom |
| `declareLightAndDarkScans`, `assertAxeScan` | `tests/tests/utils/themedAxeScans.ts`, `axeScan.ts` | E2E scans, both schemes |
| `scanLines`, `trackedFiles`, `fixtureLines`, `compareWithExpected` | `scripts/lib/text-guard.mjs` | Text-guard plumbing for the KIT-03 check |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|---|---|---|
| Node text guard for KIT-03 | ESLint `no-restricted-syntax` / `svelte/no-restricted-html-elements` | REPLACE trap on `no-restricted-syntax` (store-guard block covers `src/**`), and the HTML-elements rule cannot exempt hidden inputs. Rejected. |
| Node text guard | A vitest test that parses `.svelte` with `svelte/compiler` | AST-exact, but runs in `test:unit`, not `lint:check` as the UI-SPEC requires. Usable as a backstop, not as the gate. |
| `@testing-library/svelte` | — | Not in the repo; every existing component test uses `mount`. Do not add it. |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase (no `npm install`, no new dependency; `bits-ui` not adopted per `240-AUDIT.md`). slopcheck not run: nothing to check.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---|---|---|---|---|---|---|
| (none) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
Admin clicks / submits
   │
   ▼
Admin page (+page.svelte, R/…)  ── reads data from +page.server.ts load (URL query: tab, q, filters, page)
   │   composes
   ▼
Kit (lib/admin/components/{formField,localizedField,errorSummary,dialog,statusBanner,emptyState,table})
   │   composes shared, unchanged
   ├──► Button / Modal(<dialog>, showModal) / RadioGroup / Icon
   │
   ├──► form POST ─► server action (requireAdminAction, zod, SupabaseAdminWriter) ─► result
   │                                                             │
   │        ◄── field errors → FormField error + ErrorSummary ◄──┤
   │        ◄── outcome / refusal → StatusBanner (live | alert) ◄┘
   │
   └──► t('adminApp.kit.*') ─► Paraglide messages (7 locales, compiled into every bundle)

Proof paths:
  unit (jsdom): mount kit → flushSync → expectNoAxeViolations (no contrast)
  E2E (Chromium): admin persona sign-in → page → declareLightAndDarkScans (light, dark context) → assertAxeScan (+ raw-key gate)
  static: scripts/assert-admin-kit-markup.mjs (lint:check) over routes/admin/**, lib/admin/**, AdminNav.svelte minus kit dirs
  bundle: production build → measure.mjs → voter closure / app.css deltas vs 240 baseline
```

### Recommended Project Structure
```
apps/frontend/src/lib/admin/components/
├── formField/        FormField.svelte, CheckboxGroup.svelte, *.type.ts, index.ts, *.svelte.test.ts
├── localizedField/   LocalizedField.svelte …
├── errorSummary/     ErrorSummary.svelte …
├── dialog/           AdminDialog.svelte, ConfirmDialog.svelte …
├── statusBanner/     StatusBanner.svelte …
├── emptyState/       EmptyState.svelte …
├── table/            AdminTable.svelte (+sort, pagination, empty), Pagination.svelte …   (exists; extended)
├── jobs/             (feature components; checked by KIT-03 like pages)
└── languageFeatures/ (feature components; checked like pages)
apps/frontend/messages/<locale>/adminApp.kit.json        × 7, top-level key "adminApp.kit"
apps/frontend/project.inlang/settings.json               + "./messages/{locale}/adminApp.kit.json" in pathPattern (alphabetical)
scripts/assert-admin-kit-markup.mjs                       + scripts/fixtures/assert-admin-kit-markup.input.svelte + .expected.svelte.violations
tests/tests/specs/admin/admin-a11y-scan.spec.ts           (+ fixture/data helpers if needed)
```

### Pattern 1: Kit component unit test (mount + context mock + axe)
**What:** every kit test file is `<Name>.svelte.test.ts` (the `.svelte.` infix allows `$state` in the test, as `AdminTable.svelte.test.ts` does), mocks the contexts the component (and `Modal`) read, mounts into a `div` appended to `document.body`, `flushSync()`, asserts structure, then `await expectNoAxeViolations(target)`.
**When:** all nine contract rows of *Axe Scan Entries (Unit)*.
**Example:** see § Code Examples.

### Pattern 2: Dialog tests
`beforeAll(() => restore = polyfillDialogs())`, `afterAll(() => restore())`. Opening is synchronous with the polyfill, but `ModalContainer.handleOpen` focuses after `setTimeout(…, DELAY.sm)`: use `vi.useFakeTimers()` + `vi.advanceTimersByTime` or await a real timeout before asserting initial focus. `pressEscape()` simulates the browser's Escape → `cancel` → `close` sequence. `CopyLinkDialog.svelte.test.ts` is the in-tree admin example. [VERIFIED: `ModalContainer.svelte`, `dialogPlatform.testUtils.ts`, `CopyLinkDialog.svelte.test.ts`]

### Pattern 3: E2E scan entry under an own admin persona
Copy the `admin-contestants` shape: `test.use({ storageState: { cookies: [], origins: [] } })`; `beforeAll` mints an admin (`SupabaseAdminClient.forceRegisterAdmin`) under a spec-own address prefix, `afterAll` removes it and asserts nothing is left; each entry's `open` calls `signInToAdminApp(page, persona)` then navigates; `declareLightAndDarkScans(entry, test)`. [VERIFIED: `admin-contestants.spec.ts:116-195, 438-511`]

### Pattern 4: Static text guard with self-test
`scripts/assert-no-candidate-app-names.mjs`: `trackedFiles({ trees, skip })` (git ls-files), `scanLines`, a fixture whose expected findings are committed in a `.violations` file, `--self-test` and the self-test also run inside every gate invocation ("a guard whose fixture runs in no unit test runs it in its own gate"), `--report` mode, exit 0/1/2. [VERIFIED: file read]

### Anti-Patterns to Avoid
- **Adding an ESLint block for `routes/admin/**` that sets `no-restricted-syntax` or `no-restricted-imports`:** silently replaces the inherited `svelte/store`, deep-relative-`lib`, `TSEnumDeclaration` and adapter bans for those files (documented in `apps/frontend/eslint.config.mjs:239, 287`; guarded by `src/lib/_guards/eslint-*-guard.test.ts`).
- **Kit in `lib/components/**`:** pulls admin code into voter chunks.
- **`role="alertdialog"` or a portalled `div[role=dialog]`:** breaks T-11 locators and the View Transition invariant.
- **Numeric Tailwind spacing (`p-4`, `max-h-64`):** in this theme `p-4` is **4 px** (`--spacing-4: 0.25rem`) and `max-h-64` has no token; use the T-shirt names.
- **Sorting a server page in the browser** (T-5).
- **Destructuring `ctx.appSettings`/`ctx.dataRoot`** in migrated pages; they already use `const ctx = getAdminContext()` — keep that.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Modal dialog, focus trap, Escape, stacking, VT invariant | a new `<dialog>` wrapper | shared `Modal` (inside `AdminDialog`) | `openDialogs.ts` topmost logic, `holdOpen`, platform-close re-open are already tested |
| Inline row confirm | a new inline prompt | `ButtonWithConfirmation confirmationType="inline"` | the skill's prescribed pattern; test ids `-prompt/-confirm/-cancel` |
| Disabled-with-reason button | `disabled` + tooltip | `Button disabledReasonId` | stays in Tab order, `aria-disabled`, Playwright `toBeDisabled()` still holds |
| Radio lists | fieldset + radios | shared `RadioGroup` | already accessible and tested |
| Axe in unit tests | new axe config | `expectNoAxeViolations` | one tag set, contrast deliberately off |
| E2E axe | a new `AxeBuilder` | `declareLightAndDarkScans` → `assertAxeScan` | `assert-a11y-scan-wiring.mjs` check 4a fails any other `AxeBuilder`/`withTags`/axe import under `tests/tests/` |
| Unique ids | counters | `$props.id()` (used by `RankingInput`, `RankingCompare`, `Tabs`) | SSR/hydration-stable |
| Class merge | string concat | `concatClass(restProps, classes)` | caller wins, theme-aware tailwind-merge |

**Key insight:** every hard part (dialog platform, focus, disabled reasons, scan strictness) already exists and is tested; the kit is a thin, consistent composition layer, and its main risks are locator preservation and wiring, not widgets.

## KIT-03 guard design (recommended)

`scripts/assert-admin-kit-markup.mjs`, root script `assert:admin-kit-markup`, appended to `lint:check` (between `assert:a11y-scan-wiring` and `assert:comment-hygiene` is natural).

- **Scope:** tracked files under `apps/frontend/src/routes/admin/`, `apps/frontend/src/lib/admin/`, plus `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte`; `.svelte` (markup rules) and `.svelte`, `.ts` (the `alert(` rule). Skip test files (`*.test.ts`) and the seven kit directories `lib/admin/components/{formField,localizedField,errorSummary,dialog,statusBanner,emptyState,table}/` (U-06).
- **Refuse:** a `btn` or `btn-*` class token inside a `class` attribute value or a `class:` directive (catches `<a class="btn …">` and `Button class="btn-sm"`); `<button`; `<select`; `<textarea`; `<dialog`; `<Modal` and `<ModalContainer` / `<ConfirmationModal`; `<input` whose tag does not carry `type="hidden"`; `<ButtonWithConfirmation` whose tag does not carry `confirmationType="inline"` (the five dialog-mode uses are hand-assembled dialogs, T-9); `\balert\(` in script.
- **Multiline tags:** audit lines show `type="checkbox"` "may be on a later line". Read the whole file, blank out `<!-- -->` comments (preserving newlines for line numbers), and for each `<(input|ButtonWithConfirmation)\b` collect the tag span to its closing `>` with a brace-depth counter so `{a > b}` inside an attribute does not end it. A line-only regex will false-positive on multiline hidden inputs (24 exist).
- **Allowed:** hidden inputs, `ButtonWithConfirmation` inline, the shared `Input` on the login page (`<Input` is a component, not matched), `Button`.
- **Negative control ("seen failing"):** (1) the committed fixture with one line per rule and its `.violations` file, run by `--self-test` and by every gate run; (2) in the plan, a real seeded violation (e.g. add `<button>` to a migrated page in the working tree), run `yarn assert:admin-kit-markup`, record exit 1 and the finding line, revert, record exit 0. Additionally run the guard **before** the page migrations (it must fail with exactly the audit's counts reconciled — 12 `<button`, 16 `btn`, 10 `<select`, 4 `<textarea`, 5 `<Modal`, 2 `alert(`, 24 non-hidden… see audit) — that is the strongest "seen failing" and doubles as a progress meter. The audit's numbers are at `bc53df3f1`; re-grep.
- If the guard lands before the pages are migrated it would break `lint:check`; land it in `--report`-only wiring first, or land it in the closing plan. Recommended: write and self-test it early (wave 1 or 2), wire it into `lint:check` once the last migration plan has landed.

## Page → E2E project map (targeted runs per plan)

| Source changed | E2E projects whose tests drive it | Notes |
|---|---|---|
| `R/contestants/+page.svelte`, `ContestantTable`, `AdminTable` (+Pagination) | `admin-contestants` (47), `invitation-landing` (8: lands on the contestant list, `adminContestantsList.expectLoaded()`) | `admin-contestants` also drives pager out-of-range (`page=2` → `pager` visible, `previous`) — K10's "rendered also when no rows" rule |
| `E/+page.svelte`, `AccountSummary`, `InvitationList`, `EntityFieldsForm`, `NominationsPanel`, `CopyLinkDialog` | `admin-contestants`, `admin-nomination-review` (47: `PANEL_TEST_IDS`, `AdminAppContestant`, confirm-all dialog) | dialogs located by `getByRole('dialog').filter({ has: getByTestId(<body id>) })`; body test ids must stay inside the `<dialog>` |
| `R/pending-tasks/+page.svelte`, `BulkActionBar`, `CreatePartyDialog`, `ResolveRequestDialog`, `RowActions`, `ActionResultReport` | `admin-nomination-review` | `QUEUE_TEST_IDS` (bulk dialog, reason, merge, resolve…) |
| `R/jobs/+page.svelte`, `lib/admin/components/jobs/*` | `admin-contestants` (`menu:` test navigates to the jobs page by its nav label) | no spec asserts jobs page content beyond that; the new scan entry adds it |
| `R/question-info/+page.svelte`, `R/argument-condensation/+page.svelte` | `admin-access` (17: `page.goto(argumentCondensation)` + content read; `followLinkInsideTheApp(AdminAppQuestionInfo)`) | **`admin-access` depends on the perm-chain tail: a `--project admin-access` run pulls the whole chain ≈ full-suite time** (precedent: `242-01-perm-candidate-editing` held the lock ~40 min) |
| `messages/*/adminApp.kit.json`, retired keys, retext | every admin project reading `t()` on those pages + raw-key gate in every scan | the scans' `collectRawI18nKeyFindings` catches an uncompiled key |
| `tests/playwright.config.ts` (new project), new spec | `admin-a11y-scan` (new, 14) | plus `yarn assert:a11y-scan-wiring` |
| Untouched, no targeted run needed | `admin-account-flows` (entry screens), `perm-closed-project`, `contestant-entity-selection`, `analytics-privacy` (front page / login only) | unless a plan touches the login or front page, which it must not |

Typical targeted durations on this host: `admin-contestants` ~5 min (`242-01-admin-contestants`: 294 s, 49 tests incl. setup), `invitation-landing` ~33 s. Command:

```bash
openvaa-stack-up   # once, if Docker/Supabase are not up
flock -o /tmp/claude-0/openvaa-stack.lock \
  tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/241-0N-<project> --no-db-reset --no-watch --project <project>
```

## New E2E project wiring (`admin-a11y-scan`)

Recommended (deviation from U-08's "stored session" wording; see Pitfall 1):

- Spec `tests/tests/specs/admin/admin-a11y-scan.spec.ts`, project in the `PLAYWRIGHT_NO_A11Y`-gated array beside `a11y-smoke` and `contestant-a11y-scan`:
  ```ts
  { name: 'admin-a11y-scan', testDir: './tests/specs/admin', testMatch: /admin-a11y-scan\.spec\.ts/,
    fullyParallel: false, use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    dependencies: ['data-setup-base'] }
  ```
  (`testDir: './tests/specs/admin'` is shared with four projects, each with an explicit `testMatch`; the new one must have one too, and none of the others may collect it — they don't, their regexes name their own file.)
- Add `...(process.env.PLAYWRIGHT_NO_A11Y ? [] : ['admin-a11y-scan'])` to `PERM_CHAIN_ANCHOR` (it reads the settings row `access.adminApp` that every perm setup REPLACEs), with the anchor's docblock paragraph like the other admin projects'.
- Leaf derivation: `CLOSED_PROJECT_DEPENDENCIES` is derived automatically; nothing to add.
- Extend `scripts/assert-a11y-scan-wiring.mjs`: Check 1-style presence + `testMatch` + gating for `admin-a11y-scan`; Check 3-style anchor membership; a `GATED_FILES` entry `{ file: 'tests/tests/specs/admin/admin-a11y-scan.spec.ts', ...fromSpec('themedAxeScans', 'declareLightAndDarkScans') }`. Prove each new check fails once (remove the project / anchor entry in the working tree, run, revert).
- Persona: a spec-own prefix (e.g. `test-admin-a11y-`) via `freshInvitationAddress`, `forceRegisterAdmin` in `beforeAll`, removal + leftover assertion in `afterAll`; if `assert:test-keys-scope` or run-scoped address rules apply to new prefixes, follow `invitationConstants.ts`.
- Content anchors: the scans require a **data-driven** `contentTestId`. Today `R/jobs`, `R/question-info`, `R/argument-condensation` carry **no** `data-testid` (grep: none) — the migration plans must add one each (e.g. on the jobs stats region, the question-info form/election select, the argument-condensation form), and the axe spec's entries name them. `R/+page.svelte` is v2.20's and must not get one: use `header-logout` (rendered only for a signed-in admin, `Banner.svelte:58`) as `contentTestId` and prove reach with the "Jobs Monitoring" link (`adminLoginPage.expectAdminHome`).
- Entries (UI-SPEC): `admin-home`, `admin-contestants-list`, `admin-contestant-page`, `admin-pending-tasks`, `admin-jobs`, `admin-question-info`, `admin-argument-condensation` → 14 tests. The contestant page entry must name a base-dataset row that no other project mutates concurrently (read-only scan of a row `admin-contestants` writes is still a read race on content, not on structure; prefer a non-reserved candidate).
- Red first: a new scan has no earlier "green" form; record the red as the run before the content test ids exist (entries time out at the anchor) or with one seeded violation, then green.
- The base dataset defines candidates as `count: 0` + fixed rows (well under 50), so the list scan shows no pager on load [VERIFIED: `packages/dev-seed/src/templates/e2e/base.ts:963`]; the pager is already reached by `admin-contestants`' out-of-range test.

## Bundle and CSS re-measure (KIT-04)

1. `yarn build --filter='./packages/*'` then `yarn workspace @openvaa/frontend build` (do not run a dev server concurrently: Phase 240 found a dev server deleting `.svelte-kit/output/client/.vite/manifest.json`; the script reads `apps/frontend/build/server/nodes/*.js` instead).
2. Save the script from `240-AUDIT.md` § Measurement to a scratch path and run `node <script> apps/frontend` from the repo root.
3. Record against the baseline: `app.css` 188,070 / 30,748 gzip; voter JS closure 1,916,663 / 584,551 gzip (86 files); admin-only JS 225,840 / 76,917. Expectations: `bitsUiFiles` 0 everywhere; no kit module path in the voter closure (grep the voter files for a unique kit string, e.g. a kit CSS class combination, or check that no voter node's `imports` names a chunk containing `lib/admin/components`); voter JS delta = message catalogue delta (new `adminApp.kit` keys + U-17 retext − retired pager/localized keys, ×7 locales), because `lib/i18n/wrapper.ts` does `import * as m from '#lib/paraglide/messages.js'` [VERIFIED]; `app.css` delta = new utility classes the kit introduces (Tailwind scans the whole app into one global CSS).
4. Also grep the built CSS for `max-height:50vh` and `border-inline-start-width:4px` — the "class is generated" proof the UI-SPEC asks for K2 that jsdom cannot give.

## Paraglide / message-file conventions

- One file per namespace per locale, `apps/frontend/messages/<locale>/adminApp.kit.json`, content `{ "adminApp.kit": { "pagination": { … }, … } }` (same shape as `adminApp.jobs.json`). [VERIFIED]
- Add `"./messages/{locale}/adminApp.kit.json"` to `apps/frontend/project.inlang/settings.json` `plugin.inlang.messageFormat.pathPattern`. The plugin silently ignores a missing file; `src/lib/i18n/tests/translations.test.ts` ("every message file of the base locale is listed for compilation, and no other") catches the mismatch. [VERIFIED]
- Regenerate the key union: `yarn workspace @openvaa/frontend generate:translation-key-type` (writes `src/lib/types/generated/translationKey.ts`, prettier-formatted); `translations.test.ts` "the generated TranslationKey union matches the base-locale message keys" fails otherwise. [VERIFIED]
- `translations.test.ts` also requires: same key set in all 7 locales; no other-locale string equal to the English one unless allowlisted (strings with no letters after removing `{placeholders}` — e.g. `{field} ({language})` — are not compared); no file of another locale a copy of the base's. The UI-SPEC drafts all differ from English. [VERIFIED]
- Placeholders keep their names in every locale (`{page}`, `{pages}`, `{column}`, `{phrase}`, `{field}`, `{language}`).
- Retiring keys (U-07): `adminApp.contestants.pager.{label,next,previous,pageOf}`, `adminApp.pendingTasks.pager.{label,next,previous,pageOf}`, `adminApp.contestants.fields.localized` — remove from all 7 locales in the same commit that removes the last use, regenerate `translationKey.ts`. `pager.total` stays. No E2E file references these keys [VERIFIED: grep]. `yarn assert:i18n-catalog-namespaces` floors are far below the counts; a dozen removals do not trip them.
- Unit tests see the key itself (`lib/testing/__mocks__/paraglide-messages.ts` returns the key, placeholders substituted), so tests assert keys, not English (T-12 precedent).

## Common Pitfalls

### Pitfall 1: The new axe project under the stored admin session pulls the whole perm chain
**What goes wrong:** `data-setup-admin-auth` depends on `voter-prefs-tracking` (perm-chain tail). A project depending on it makes every `--project admin-a11y-scan` run execute the chain (~40+ min here), turning each plan's targeted run into a near-full run, and it scans after `perm-access-disable` et al. have rewritten settings.
**How to avoid:** own persona + `data-setup-base` + `PERM_CHAIN_ANCHOR` (the `admin-contestants` shape). Record this as the implementation of U-08 and flag it to the operator in the plan (substance of U-08 unchanged).
**Warning signs:** a targeted run listing perm setups in its project list.

### Pitfall 2: Locator drift during migration
**What goes wrong:** a `data-testid` ends on a wrapper instead of the control (`fill`/`selectOption` then fail), a dialog body test id moves outside the `<dialog>` (the `getByRole('dialog').filter({ has })` locator stops matching), a confirm button loses its page-owned label (specs read it via `messageOf`).
**How to avoid:** K1 forwards all non-contract props (incl. `data-testid`, `name`) to the control; K5/K6 forward `data-testid` to the `<dialog>` plus `confirmTestId`/`cancelTestId`; keep `admin-contestant-confirm-body`, `…-detach-body`, `…-nominations-confirm-all-body` inside the dialog body. Diff the set of `data-testid` values per file before/after each migration (grep) and record "unchanged" in the summary.

### Pitfall 3: Focus return on dialog close is not implemented by `ModalContainer`
**What goes wrong:** `ModalContainer` calls `close()` and nothing else; whether focus returns to the opener depends on the browser's dialog focusing steps. [VERIFIED: `ModalContainer.svelte` read; browser behaviour ASSUMED]
**How to avoid:** `AdminDialog` records `document.activeElement` when it opens and restores it (if still connected) on close; unit-test it with `polyfillDialogs()` (the polyfill does no focus restoration, so the test proves the kit's own code).

### Pitfall 4: Initial focus is asynchronous
`ModalContainer.handleOpen` focuses after `setTimeout(DELAY.sm)`, with `autofocusId` else first focusable descendant. The `✕` close button is rendered after the children and actions, so "first focusable" is the body's first control. For K6 danger (focus Cancel, U-12) and default (focus Confirm) pass `autofocusId` = the button's id (Button forwards `id`). Unit tests must advance timers before asserting `document.activeElement`.

### Pitfall 5: jsdom proves no layout and no CSS
`expectNoAxeViolations` disables `color-contrast`; jsdom loads no Tailwind. K2's "`max-h-[50vh]` is generated" cannot be proven in vitest as configured: assert the class in the unit test, prove generation by the build CSS grep (§ Bundle) and laid-out behaviour by the `admin-question-info` E2E assertion the UI-SPEC adds. Every kit state that can appear on a page must be reached by some E2E scan (T-10).

### Pitfall 6: Live region announced only if mounted before the message
K7 `mode="live"`: the `role="status" aria-live="polite"` element must be in the DOM, empty, before the first message; conditionally rendering the whole region swallows the first announcement. Unit test: mount empty → region exists, no box; set message → box renders inside the same element.

### Pitfall 7: Success criterion 3's lint clause vs U-13 "vacuous"
**What goes wrong:** criterion 3 says "a lint rule refuses it elsewhere (seen failing)"; U-13 ★ says vacuous (no library, no rule). A verifier reading the criterion literally may fail the phase.
**How to avoid:** the plan states the U-13 disposition explicitly and its evidence (bundle check, `bitsUiFiles: 0`), and leaves the alternative (pre-emptive ban with a negative control) to the operator. If the operator picks the alternative, see Pitfall 8.

### Pitfall 8: ESLint flat-config REPLACE trap
A new config object setting `no-restricted-imports` for `src/lib/**` or `src/routes/**` replaces the inherited arrays (the `svelte/store` path ban and the deep-relative-`lib` pattern ban at `eslint.config.mjs:239-262`, the adapter-boundary block at `:287-323`) for every matched file, with zero errors. Any `bits-ui` ban must be **spread into the existing arrays**, with the guard tests in `src/lib/_guards/` extended. [VERIFIED: config comments and guard tests]

### Pitfall 9: Parallel waves share files and the stack
Plans that both edit `adminApp.contestants.json` (pager retirement for P1, `fields.localized` retirement + U-17 retext for P5) or `adminApp.pendingTasks.json` must not be in the same wave. Every E2E run takes `flock -o /tmp/claude-0/openvaa-stack.lock` (243/244 contend for it; expect waits). `-o` matters: `openvaa-stack-up` leaked the lock fd into dockerd once (240-01-SUMMARY).

### Pitfall 10: The full run's expected total includes other phases
`242-full` = 1028. Phase 241 adds 14 (`admin-a11y-scan`) plus any test a plan adds (e.g. the question-info scroll assertion if written as its own test, or new `admin-contestants`/`admin-nomination-review` cases). Phases 243/244 commits landing before 241's full run carry their own deltas; the expected total is written before the run as the sum, per the 240-03 precedent.

### Pitfall 11: Unit tests coupled to today's markup
`EntityFieldsForm.svelte.test.ts:131` reads `button[type="submit"]` text (key `actions.saveAgain` — still true after U-17); `pending-tasks/page.svelte.test.ts` reads `input[type="checkbox"]`, `form[method="POST"]`, `input[name="actions"]`; `NominationsPanel.svelte.test.ts` reads `label.htmlFor === input.id` and dialog buttons; `RowActions.svelte.test.ts:102` asserts no `button`. These must keep passing (or be rewritten deliberately, stating why). `jobsPage.svelte.test.ts` reads `.stat-value` (unchanged).

### Pitfall 12: `alert()` removal changes control flow
`JobDetails.svelte:65` and `R/jobs/+page.svelte:35` call `alert()` in a catch; replacing it with a K7 `mode="alert"` banner needs state (`let abortError = $state<string>()`) cleared on the next attempt. U-19's rewording is recorded only.

## Code Examples

### Kit unit test skeleton (mount, context mock, axe)
```ts
// Source: pattern of apps/frontend/src/lib/components/ranking/RankingDisplay.svelte.test.ts and
// apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte.test.ts
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));

const { FormField } = await import('./index.ts');

let cleanup: (() => void) | undefined;
afterEach(() => cleanup?.());

function render(props: Record<string, unknown>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(FormField, { target, props });
  flushSync();
  cleanup = () => { unmount(component); target.remove(); };
  return target;
}

describe('FormField', () => {
  it('ties hint and error to the control and marks it invalid', async () => {
    const target = render({ kind: 'text', label: 'Name', hint: 'As shown to voters', error: 'Required', id: 'f' });
    const input = target.querySelector('input')!;
    expect(input.getAttribute('aria-describedby')).toBe('f-hint f-error');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    await expectNoAxeViolations(target);
  });
});
```

### Dialog test setup
```ts
// Source: apps/frontend/src/lib/components/modal/dialogPlatform.testUtils.ts
import { polyfillDialogs, pressEscape } from '#lib/components/modal/dialogPlatform.testUtils.ts';
let restore: () => void;
beforeAll(() => { restore = polyfillDialogs(); });
afterAll(() => restore());
// open → vi.advanceTimersByTime(...) (ModalContainer focuses after DELAY.sm) → assert document.activeElement
// pressEscape() → dialog closed, onClose ran, focus back on the opener (kit's own restore)
```

### Scan entry in the new spec
```ts
// Source: tests/tests/specs/admin/admin-contestants.spec.ts:438-452
declareLightAndDarkScans(
  {
    name: 'admin-jobs',
    routeId: 'AdminAppJobs',
    contentTestId: 'admin-jobs-stats',            // added to R/jobs/+page.svelte by the migration plan
    open: async (page) => {
      await signInToAdminApp(page, persona);
      await page.goto(buildRoute({ route: 'AdminAppJobs', locale: 'en' }));
    },
    reach: async (page) => { await expect(page.getByTestId('admin-jobs-stats')).toBeVisible(); },
    proveReach: async (page) => { await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); }
  },
  test
);
```

## State of the Art

| Old Approach (in tree) | Current Approach (this phase) | Impact |
|---|---|---|
| `select select-bordered`, `input-bordered` (not DaisyUI 5 classes: no CSS) | `select`/`input` + `vaa-control-edge` (T-1) | visible 2-px edge on migrated controls (intended change) |
| `font-semibold`, `font-medium`, `font-mono` (no CSS in this theme) | `font-bold` / `font-normal` (T-2) | removed where touched |
| hand pagers ×2 | `AdminTable` `pagination` / `Pagination` | keys moved verbatim to `adminApp.kit.pagination.*` |
| `alert()` | K7 `mode="alert"` | announced, localized |

**Deprecated/outdated:** UI-SPEC's spacing note says the theme "defines no numeric `--spacing-*` step"; it does (`--spacing-2 … --spacing-100`, px-named: `p-4` = 4 px, `p-16` = 16 px) [VERIFIED: `app.css:153-177`]. The rule "T-shirt names only" stands; the reason is that numeric classes mean pixels here, not Tailwind's 4× scale. `border-s-4` does compile (Tailwind 4 maps a bare integer border width to `<n>px`) [VERIFIED: `node_modules/tailwindcss/dist/lib.js`]; the theme's own name for 4 px is `border-s-xl` (`--border-width-xl: 4px`), which `concatClass`'s tailwind-merge config knows (`BORDER_WIDTH_WORD_NAMES`).

## Recommended plan split and wave order

| Wave | Plan | Content | Targeted E2E after last code commit |
|---|---|---|---|
| 1 | 241-01 | `adminApp.kit.json` ×7 (all kit keys up front, incl. pager/localized copied verbatim, no retirements yet), `pathPattern`, `translationKey.ts`; `FormField` + `CheckboxGroup`, `LocalizedField`, `ErrorSummary`, `StatusBanner`, `EmptyState`, each with unit + axe; KIT-03 guard script + fixture + self-test (not yet in `lint:check`; `--report` shows the pre-migration findings = "seen failing" against the real tree) | none (no route or spec touched; message files compile into every page → optionally `admin-contestants` smoke) |
| 2 | 241-02 | `AdminDialog`, `ConfirmDialog` (type-to-confirm, focus rules, pending, refusal banner, focus restore) | none |
| 2 | 241-03 | `AdminTable` sort (K9) + `Pagination` (K10) + `empty` snippet + checkbox style (U-11) | `admin-contestants`, `admin-nomination-review` (AdminTable is live on both lists) |
| 3 | 241-04 | P1, P2 (lists): search/filters/FormField selects, K8, K10 via `AdminTable`, K7; retire pager keys (contestants + pendingTasks) | `admin-contestants`, `invitation-landing`, `admin-nomination-review` |
| 3 | 241-06 | P9–P12 pending-task dialogs (`lib/admin/pendingTasks/components/*`) | `admin-nomination-review` (serialised with 241-04's run by the lock) |
| 4 | 241-05 | P3–P8 contestant page + components; U-17 retext; retire `fields.localized` | `admin-contestants`, `admin-nomination-review` |
| 4 | 241-07 | P13–P15 LLM pages + jobs; add content test ids for the three pages | `admin-contestants` (menu → jobs); `admin-access` **pulls the chain** — see note |
| 5 | 241-08 | `admin-a11y-scan` spec + project + anchor + wiring assert (each new check seen failing); KIT-03 guard into `lint:check` with seeded-violation negative control; bundle re-measure; `.claude/skills/components/admin-kit.md` delivered API; full run `241-full` | `admin-a11y-scan` red→green; then the full run |

241-05 and 241-04 both edit `adminApp.contestants.json` → different waves (as above). 241-07's `admin-access` obligation: either accept one chain-length targeted run, or schedule 241-07 immediately before 241-08 and record in 241-07 that its `admin-access` proof is a `--project admin-access` run (chain, ~40 min) — the full run does not waive a plan's targeted run under the operator ruling. Alternatively merge 241-07 into 241-08 so the one chain-length run is the full run; that makes 241-08 large. Planner's call; the cost is time, not risk.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Chromium does not reliably restore focus to the opener when a modal `<dialog>` is closed programmatically, so the kit must do it itself | Pitfall 3 | Low: implementing restore is harmless if the browser also does it |
| A2 | A `--project admin-a11y-scan` run with the own-persona wiring finishes in minutes (like `admin-contestants`, ~5 min) | Pitfall 1 | Medium for scheduling only |
| A3 | Operator accepts own-persona wiring as satisfying U-08 | New E2E project wiring | Low: substance unchanged; flag it in the plan |
| A4 | The question-info and argument-condensation pages render their form (not the layout's `ErrorMessage`) on the E2E stack without LLM configuration | Axe entries | Medium: the scan still scans what loads; the plan records the state proved (UI-SPEC "not read") |
| A5 | `--spacing-*: initial` also removes the bare `--spacing` multiplier, so unlisted numeric spacing classes generate no CSS | State of the Art | Low |

## Open Questions (RESOLVED)

1. **U-08 wiring (stored session vs own persona).** Recommendation: own persona; state it in the plan's frontmatter as the U-08 implementation and let the operator veto.
   **RESOLVED in 241-09:** the `admin-a11y-scan` project signs in its own persona under its own address prefix with an empty stored session and depends on `data-setup-base` only (not the perm chain); the plan records this as the U-08 implementation, operator-vetoable.
2. **U-13 vs criterion 3's "lint rule … (seen failing)".** Recommendation: keep ★ (vacuous) and cite the bundle evidence; if the operator wants the pre-emptive ban, spread it into the existing `no-restricted-imports` arrays and extend the `_guards` tests.
   **RESOLVED in 241-09:** kept at its recorded decision, vacuous: Phase 240 adopted no external library, so no lint rule is added; the bundle measurement (`bits-ui` absent from every snapshot) is the evidence. Operator-overrulable: if the operator asks for the pre-emptive ban, it lands as stated in the recommendation above.
3. **Which base-dataset candidate the contestant-page scan uses.** Pick a confirmed, non-reserved candidate no project writes; read its id at run time by external id (`SupabaseAdminClient.findData`), never transcribe a UUID.
   **RESOLVED in 241-09:** `test-e2e-base-ca-ba-1`, a confirmed base-dataset candidate no spec or fixture under `tests/tests` names; its id is read at run time by external id.
4. **U-18 / U-19.** Not applied unless the operator confirms; if U-19 is confirmed, land it in 241-07 with P15.
   **RESOLVED (not applied):** neither is applied in this phase; 241-07 changes no message file (U-19) and 241-08 keeps the dialog confirm labels (U-18). A later operator confirmation of U-19 lands in 241-07 with P15.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, scripts | yes | v24.21.0 | — |
| Yarn | workspaces | yes | 4.18.1 | — |
| Docker + Supabase stack | E2E | yes (not started at boot) | Docker 29.9.3 | `openvaa-stack-up` |
| `flock` | shared-stack lock | yes | `/usr/bin/flock` | — |
| Playwright browsers | E2E | yes | `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` | — |
| `E2E_SLOW_HOST=1` | full run green on 4 CPUs | set | — | — |

**Missing dependencies:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (jsdom, `globals: true`) for the frontend; Playwright for E2E; Node text guards |
| Config file | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run src/lib/admin src/routes/admin` |
| Full suite command | `yarn test:unit && yarn lint:check && yarn workspace @openvaa/frontend check`; E2E full: `flock -o /tmp/claude-0/openvaa-stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/241-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| KIT-02 | FormField / CheckboxGroup states + axe | unit | `yarn workspace @openvaa/frontend vitest run src/lib/admin/components/formField` | ❌ Wave 0 |
| KIT-02 | LocalizedField, ErrorSummary (focus, link moves focus) + axe | unit | `… vitest run src/lib/admin/components/localizedField src/lib/admin/components/errorSummary` | ❌ |
| KIT-02 | AdminDialog / ConfirmDialog (focus, pending, type-to-confirm, restore) + axe | unit | `… vitest run src/lib/admin/components/dialog` | ❌ |
| KIT-02 | StatusBanner (live region pre-mounted, tones), EmptyState + axe | unit | `… vitest run src/lib/admin/components/statusBanner src/lib/admin/components/emptyState` | ❌ |
| KIT-02 | AdminTable sort (`aria-sort`, caption), pagination (first/middle/last/out-of-range), empty + axe | unit | `… vitest run src/lib/admin/components/table` | ✅ (extend) |
| KIT-02 | i18n: key parity, pathPattern, TranslationKey union | unit | `… vitest run src/lib/i18n/tests/translations.test.ts` | ✅ |
| KIT-03 | no raw markup outside kit; guard self-test; seeded violation fails | static | `yarn assert:admin-kit-markup` / `node scripts/assert-admin-kit-markup.mjs --self-test` | ❌ |
| KIT-03 | migrated pages keep behaviour and locators | E2E | `--project admin-contestants`, `admin-nomination-review`, `invitation-landing`, `admin-access` | ✅ |
| KIT-04 | no `bits-ui`, no kit in voter closure, deltas attributable | build measurement | production build + audit `measure.mjs` | ❌ (script in audit text) |
| KIT-06 | 7 pages × light/dark, 0 violations | E2E | `--project admin-a11y-scan` | ❌ |
| KIT-06 | wiring cannot silently drop the project | static | `yarn assert:a11y-scan-wiring` | ✅ (extend) |

### Sampling Rate
- **Per task commit:** the quick vitest command for the touched directory; `yarn assert:admin-kit-markup --report` during migrations.
- **Per plan:** `yarn lint:check`, `yarn workspace @openvaa/frontend check`, `yarn test:unit` (frontend workspace at least), then the plan's targeted E2E runs under the lock.
- **Phase gate:** `241-full` green, total = 1028 + 14 + other recorded deltas, before `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `src/lib/admin/components/{formField,localizedField,errorSummary,dialog,statusBanner,emptyState}/*.svelte.test.ts` — KIT-02
- [ ] `scripts/assert-admin-kit-markup.mjs` + `scripts/fixtures/assert-admin-kit-markup.input.svelte` + `.expected.svelte.violations` — KIT-03
- [ ] `tests/tests/specs/admin/admin-a11y-scan.spec.ts` + project + anchor + wiring assert — KIT-06
- [ ] Content test ids on `R/jobs`, `R/question-info`, `R/argument-condensation` — KIT-06 anchors
- Framework install: none.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (unchanged) | existing admin login / gates |
| V3 Session Management | no | — |
| V4 Access Control | no change | `requireAdminAction`, RLS (untouched; page actions keep their server checks) |
| V5 Input Validation | yes (display only) | existing zod validation in actions; kit shows errors; text rendered with Svelte escaping, no `{@html}` in the kit |
| V6 Cryptography | no | — |

| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| XSS via field error / banner message | Tampering | Svelte text interpolation only; never `{@html}` for messages or `typeToConfirm` phrase |
| Destructive action without confirmation | Repudiation/Tampering | K6 `danger` with Cancel focused; type-to-confirm built (first consumer 245) |
| E2E persona leftovers | Information disclosure | spec-own address prefix, `afterAll` removal + leftover assertion |

## Sources

### Primary (HIGH confidence, read in the tree)
- `241-UI-SPEC.md`, `240-AUDIT.md`, `240-CONTEXT.md`, `240-02/03-SUMMARY.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `research/PITFALLS.md`
- `apps/frontend/vitest.config.ts`, `src/lib/testing/axe.ts`, `src/lib/testing/__mocks__/paraglide-messages.ts`, `src/lib/components/modal/{Modal,ModalContainer}.svelte`, `dialogPlatform.testUtils.ts`, `ButtonWithConfirmation.svelte`, `AdminTable.svelte.test.ts`, `CopyLinkDialog.svelte.test.ts`, `RankingDisplay.svelte.test.ts`
- `apps/frontend/src/app.css` (`@theme` spacing / border / text tokens, `vaa-control-edge`), `src/lib/utils/components.ts`, `src/lib/i18n/wrapper.ts`, `src/lib/i18n/tests/translations.test.ts`, `project.inlang/settings.json`, `messages/README.md`
- `apps/frontend/eslint.config.mjs`, `src/lib/_guards/eslint-adapter-singleton-guard.test.ts`
- `tests/playwright.config.ts` (admin projects, `PERM_CHAIN_ANCHOR`, `PLAYWRIGHT_NO_A11Y` block), `tests/tests/utils/{themedAxeScans,axeScan}.ts`, `tests/tests/specs/admin/*.spec.ts`, `tests/tests/fixtures/admin/*`, `tests/tests/utils/{adminContestantsData,adminNominationReviewData,adminCredentials}.ts`, `tests/tests/setup/admin/admin-auth.setup.ts`, `tests/scripts/e2e-run.sh` header
- `scripts/assert-a11y-scan-wiring.mjs`, `scripts/assert-no-candidate-app-names.mjs`, `scripts/lib/text-guard.mjs`, `scripts/assert-i18n-catalog-namespaces.mjs`, root `package.json` (`lint:check` chain)
- `tests/e2e-runs/242-full/results.json` (per-project counts), `242-01-admin-contestants`, `240-01-invitation-landing` (durations)
- `node_modules/tailwindcss/dist/lib.js` (bare-integer border width)

### Secondary / Tertiary
- None used; no web source was needed.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; all modules read.
- Architecture / wiring: HIGH — project config, fixtures and guard conventions read; U-08 deviation is a recommendation.
- Pitfalls: HIGH for tree-derived ones; MEDIUM for A1 (browser focus restore) and A4 (LLM pages' E2E state).

**Research date:** 2026-12-13
**Valid until:** 2027-01-12 (or the next rebase onto v2.20, whichever is first: Header/Layout/front page may change under it)
