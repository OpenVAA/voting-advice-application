# Phase 199: Correctness Fixes - Research

**Researched:** 2026-11-28
**Domain:** SvelteKit 2 / Svelte 5 frontend bug fixes (load invalidation, component props, layout CSS, keyboard handling, `@html` link rendering, i18n wrapper)
**Confidence:** HIGH for FIX-06, FIX-08, FIX-09, FIX-10 (root causes reproduced or read in source); MEDIUM for FIX-05 (mechanism chosen from SvelteKit 2.70.3 source, not yet run in a browser); MEDIUM for FIX-07 (layout numbers measured by the todo's probe; the new layout is untested)

## Summary

Six independent defects, each already located by a pending todo. Four are small and local: FIX-09 is a one-line bug in `InfoAnswer.svelte`. FIX-06 is an unguarded `.map` in an `Input.svelte` effect. FIX-08 needs a key handler in `Layout.svelte`. FIX-10 changes the two lookup paths of the `t()` wrapper. FIX-07 is a layout change in `MultipleTextPart.svelte` that follows a direction the operator gave on 2026-10-10. FIX-05 is the one design task: the entity-level server load of the Contestant App reruns only when the entity params change, by explicit design (`layout.tracking.test.ts` guards this), and FIX-05 needs it to rerun on navigation.

I reproduced the FIX-06 crash in a scratch vitest run against the real `Input.svelte`. Mounting with no value does not throw. **Any later change to the props object that `QuestionInput` spreads** resets the bindable `value` to the parent's `undefined`, the effect runs, and it throws exactly `TypeError: Cannot read properties of undefined (reading 'map')`. On the profile, `userData.current` changes (an image upload, any other answer), so the spread is re-derived. That is why the todo saw the line right after the journey's portrait-upload step.

FIX-05 recommendation: add a dependency key to the entity-level load and call `invalidate(key)` from an `afterNavigate` in the entity `+layout.svelte`, for navigations that stay inside the same entity. Add an "apply only what changed" guard in that layout's effect, so a refresh that brings identical data churns nothing. Do **not** call `invalidate` from `beforeNavigate` or `onNavigate`: in SvelteKit 2.70.3 `_invalidate()` replaces the navigation token and aborts the navigation in flight. Do not track `url` in the load either: every question-to-question navigation would gain a blocking server round trip that runs the whole parent chain.

**Primary recommendation:** Six small plans plus a closing full-run plan. Each plan writes its red-first unit or component test first and then the fix, with one E2E project per fix as browser proof. FIX-06 and FIX-08 both edit `tests/tests/specs/contestant/contestant-journey.spec.ts`, so they must not run in the same wave, or they share one plan.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| FIX-05 refresh of entity, nominations, task state | Frontend Server (SvelteKit server load: the entity-level `+layout.server.ts` gets a `depends` key) | Browser (`afterNavigate` in the entity `+layout.svelte` triggers `invalidate`) | The rows come from a server load over the user's cookie session; only the browser knows a navigation happened. The server gates (`(nominated)` load, preview load) are already correct |
| FIX-06 select-multiple value guard | Browser (component `Input.svelte`) | — | Pure client-side reactive state |
| FIX-07 320 px reflow of the multi-text row | Browser (CSS in `MultipleTextPart.svelte`) | — | Tailwind v4 classes, container query |
| FIX-08 drawer Escape and focus return | Browser (`Layout.svelte`) | — | Keyboard handling and focus management |
| FIX-09 link-list rendering | Browser / SSR (`InfoAnswer.svelte`, rendered both sides) | — | String building plus `sanitizeHtml` (DOMPurify) |
| FIX-10 missing translation params | Browser + SSR (`lib/i18n/wrapper.ts`, `overrides.ts`) | — | `t()` runs on both sides |

## Project Constraints (from CLAUDE.md)

- **E2E cardinal rule.** No failing, skipped or "did not run" E2E test. No flaky exemptions. Inside a phase, use targeted per-project runs: each new or rewritten test red first, then green, plus one targeted green run per plan after its last code commit (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project <p>`; the wrapper keeps only its last `--project`). The **phase's final plan makes one complete full-suite run**, judged against the last full run with the summed test-count deltas. Each plan records its project test-count deltas and title pins.
- **Closing gate.** Phase 199's closing full run waits for Phase 197 (PERF-05) to be green (ROADMAP standing rule).
- **Environment.** Docker is not started at boot. Run `openvaa-stack-up` from the repo root before any E2E run. `E2E_SLOW_HOST=1` is set; on a branch without PR #909, use `--project` runs (user CLAUDE.md).
- **Svelte 5 context destructuring rule.** Never destructure a reactive accessor (`ctx.nominations`, `ctx.taskState`, `ctx.dataRoot`, …). Never alias `dataRoot` through `$derived`. Stable members (`t`, `getRoute`, `userData`, `setDataRoot`) may be destructured.
- **Results-navigation invariants.** These are voter-side (`(located)` load, View Transitions with a modal open). FIX-08 must not add a `view-transition-name`. FIX-05 should copy the spirit: no tracked `url` read in a contestant load either (see Pitfall 1).
- **Comment hygiene.** No historical narrative, no `.planning/` paths, no `D-NN` ids, no phase or plan numbers beyond the bare `see phase N` form, nothing addressed to the reviewer. Exported symbols keep TSDoc. **The docblocks of both entity-level loads currently say "it reruns only when the selected entity changes" and must be rewritten to describe the code as it now is.**
- **Svelte warning format.** Only `// svelte-warning: accepted — <rationale>`, and only as a fallback.
- **WCAG 2.1 AA** for every changed surface. The authenticated axe scan family must still pass (standing rule).
- **Localization.** FIX-07 and FIX-08 add no strings. If any plan adds a string, it ships in all seven locales.
- **TypeScript strict, no `any`.** Check against `.agents/code-review-checklist.md`.
- **Never** edit generated `src/lib/paraglide/**` (gitignored, produced by `paraglide:compile`).

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FIX-05 | After an administrator changes a candidate's entity or nomination, home, menu and task state show it on the next navigation, without signing out | § FIX-05: dependency key plus `afterNavigate` → `invalidate`; the guard; E2E in `perm-unnominated-entities` (helpers `setNominationState`, `setAnswers`, `setOrganizationName`) |
| FIX-06 | Open and save an ordered multiple-choice question with no answer, with no unhandled error | § FIX-06: reproduced; guard both branches of the `Input.svelte` effect; component test that changes props after mount |
| FIX-07 | A profile with a multiple-text info question fits 320 px | § FIX-07: drop the hidden label's reserved width (`sr-only`), wrap the buttons in narrow containers (Tailwind v4 `@container`); `expectFitsViewport` on the base candidate's profile |
| FIX-08 | Drawer closes on Escape and returns focus to its opener | § FIX-08: `<svelte:window onkeydown>` in `Layout.svelte`, guarded by `defaultPrevented` and the open-dialog stack; extend `Layout.svelte.test.ts` |
| FIX-09 | A voter sees every link of a link-list answer as its own link | § FIX-09: `formatLinkListItem` ignores its argument; fix plus component test with 2 or more links |
| FIX-10 | No string renders "undefined" or a raw `{placeholder}` when a param is missing | § FIX-10: fill missing params with `''` on both the Paraglide path and the override path; unit tests, and an update to an existing override test that pins the old behaviour |
</phase_requirements>

## Standard Stack

No new packages. Everything is in the tree already.

### Core (verified installed versions)
| Library | Version | Purpose | Note |
|---------|---------|---------|------|
| svelte | 5.57.1 | runes components | [VERIFIED: node_modules/svelte/package.json] |
| @sveltejs/kit | 2.70.3 | `depends`, `invalidate`, `afterNavigate` | [VERIFIED: node_modules/@sveltejs/kit/package.json; client.js read] |
| tailwindcss | 4.3.3 | `@container`, `@min-[…]:` container variants | [VERIFIED: node_modules/tailwindcss/theme.css — `--container-3xs` 16rem … `--container-sm` 24rem; app.css does NOT reset `--container-*`] |
| daisyui | 5.7.46 | drawer, btn | [VERIFIED: node_modules] |
| intl-messageformat | (installed) | override formatting | [VERIFIED: probed in node: missing arg throws `The intl string context variable "name" was not provided`] |
| isomorphic-dompurify | (installed) | `sanitizeHtml` | [VERIFIED: probed — strips `target="_blank"`, keeps `rel` and `class`] |
| vitest | 5.0.2 (jsdom) | unit and component tests | [VERIFIED: apps/frontend/vitest.config.ts] |
| @playwright/test | 1.63.0 | E2E | [VERIFIED] |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed by this phase. Not applicable.

## Architecture Patterns

### Data flow for FIX-05 (the one design change)

```
Admin writes a row (Admin App / SQL / test helper)
                │
Candidate clicks an in-app link inside /contestant/<type>/<id>/...
                │
SvelteKit client navigate() ──► load_route: entity-level server load NOT rerun (deps unchanged) ──► page renders (stale)
                │
afterNavigate (entity +layout.svelte)
   ├─ type === 'enter'                       → skip (the load just ran)
   ├─ from/to not the same entity            → skip (the load reran for the param change)
   ├─ (no route filter: question → question invalidates too; strict reading of FIX-05 chosen, see A1)
   └─ otherwise → invalidate(CONTESTANT_ENTITY_DEPENDENCY)
                │
__data.json request: server runs the user-level load (via parent()), the entity load (fresh entity + nominations + questions)
   and, because they await parent(), the (nominated) group load / preview load
                │
   ├─ redirect (e.g. nomination removed while on a (nominated) page) → client follows it to the home
   └─ data ──► page.data.contestantUserData updates ──► contestantCtx.nominations / taskState (derived from page.data)
                    └─► entity +layout.svelte $effect: apply-if-changed guard
                           ├─ unchanged → nothing re-provided (no question-object churn, no Input prop reset)
                           └─ changed   → setDataRoot(provideQuestionData) + userData.init (keeps the draft for the same entity)
```

### Component responsibilities / files per fix

| Fix | Source files | Test files (existing → new) |
|-----|-------------|------------------------------|
| FIX-05 | `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts` (add `depends`; rewrite docblock), `…/[entityId=uuid]/+layout.svelte` (`afterNavigate`, guard), a new constant module (e.g. `apps/frontend/src/lib/contestant/utils/entityDependency.ts` exporting `CONTESTANT_ENTITY_DEPENDENCY = 'app:contestant-entity'`), docblock of `…/(nominated)/+layout.server.ts` ("runs once per entry" stops being true when its parent reruns) | `…/[entityId=uuid]/layout.tracking.test.ts` (assert `depends(key)` is called and is the only new event member), `…/[entityId=uuid]/layout.svelte.test.ts` (mock `$app/navigation`, capture the `afterNavigate` callback); E2E `tests/tests/specs/perm/perm-unnominated-entities.spec.ts` |
| FIX-06 | `apps/frontend/src/lib/components/input/Input.svelte` (effect at lines 244–255) | new `apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts`; E2E `contestant-journey.spec.ts` (pageerror collector around steps 12–13) |
| FIX-07 | `apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte` (maybe `../shared.ts` if a class constant is shared) | E2E: base candidate's profile at 320 and 390 px (see § FIX-07); optional jsdom class assertion |
| FIX-08 | `apps/frontend/src/lib/layouts/main/Layout.svelte`; optionally `apps/frontend/src/lib/components/modal/openDialogs.ts` (export `hasOpenDialog()`) | `apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts` (new cases); `tests/tests/fixtures/shared/navMenu.fixture.ts` (`closeNav` comment says Escape does not work; add `closeNavByEscape()` or an assertion step); `contestant-journey.spec.ts` lines 401 and 938 (the Escape presses that do nothing today) |
| FIX-09 | `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte` | new `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` |
| FIX-10 | `apps/frontend/src/lib/i18n/wrapper.ts`, `apps/frontend/src/lib/i18n/overrides.ts` (maybe a new pure helper module under `lib/i18n/`) | `lib/i18n/tests/overrides.test.ts` (the case "returns raw template on ICU parse error" pins behaviour FIX-10 changes), new `lib/i18n/tests/wrapper.test.ts`, optional extension of `lib/i18n/tests/compiledMessages.test.ts` |

### File overlaps (for wave splitting)

| File | Fixes | Consequence |
|------|-------|-------------|
| `tests/tests/specs/contestant/contestant-journey.spec.ts` | FIX-06 (pageerror assertion in steps 12–13), FIX-08 (Escape presses at lines 401 and 938) | Different waves, or one plan |
| `apps/frontend/src/lib/components/input/` | FIX-06 (`Input.svelte`), FIX-07 (`parts/MultipleTextPart.svelte`) | Different files, so safe in parallel; both feed Phase 205 |
| `tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts` | FIX-07 (a step to show a multi-text question's translations, if added), possibly FIX-06 | Keep FIX-06's E2E in the journey spec to avoid a conflict |
| `apps/frontend/src/lib/i18n/*` | FIX-10 only (Phase 202 waits for 199) | — |
| entity `+layout.server.ts` / `+layout.svelte` | FIX-05 only. Phase 198 owns `hooks.server.ts` and the protected user-level load (`(protected)/+layout.server.ts`) | Name owned files in both phases' plans |
| `apps/frontend/src/lib/components/modal/openDialogs.ts` | FIX-08 (optional `hasOpenDialog`) | Phase 200 scans modals; small overlap risk |

The E2E runs share one local Supabase stack, and the wrapper restarts it at the end of each run, so **browser-proof runs are serial** even when plans run in parallel.

### Anti-Patterns to Avoid
- **`invalidate()` inside `beforeNavigate` or `onNavigate`.** `_invalidate()` does `token = {}` after a microtask. `navigate()` then sees `token !== nav_token` (client.js lines 1809 and 1988) and drops the navigation, so the click does nothing. [VERIFIED: node_modules/@sveltejs/kit/src/runtime/client/client.js lines 417–460, 1712–1810]
- **Tracking `url` in the entity load to force reruns.** It makes every navigation, including question → question, wait for a server round trip that runs `getUser` + entities + entity + questions. It also contradicts the guarded design (`layout.tracking.test.ts`).
- **Re-providing identical question data.** `DataRoot.provideQuestionData` *replaces* every object whose id exists [VERIFIED: packages/data/src/root/dataRoot.ts:707]. New identities re-derive `QuestionInput.inputProps`, and that resets `Input`'s bindable value (the FIX-06 mechanism) and can discard typed text not yet committed.
- **Overwriting the `map` argument** (FIX-09) or casting away `undefined` (`value as Array<Id>`, FIX-06). Each is the bug itself.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Rerunning a server load from the client | Custom fetch of entity data into a store | `depends(key)` + `invalidate(key)` | SvelteKit runs parents, gates and redirects consistently |
| Topmost-modal detection for Escape | New stack | `$lib/components/modal/openDialogs.ts` (`isTopmostDialog`; add `hasOpenDialog`) | ModalContainer and DrawerHost already register there |
| Narrow-container layout | JS ResizeObserver | Tailwind v4 `@container` + `@min-[…]:`/`@sm:` variants | Built in, SSR-safe |
| ICU argument discovery | Regex over `{…}` | `new IntlMessageFormat(t, locale).getAst()` (element types 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural) | Regex fails on nested plural/select [VERIFIED: probed AST output] |
| URL validation | New parser | `checkUrl` / `getLinkText` in `$lib/utils/links` | Already used by InfoAnswer |

## Per-fix findings

### FIX-05: stale entity after an administrator's change

**Reproducing condition.** The candidate has the app open, and an administrator adds, removes or confirms a nomination, or changes the entity (answers, name). The candidate then navigates in-app (menu → nominations view, home). The view shows the state of the last load. [CITED: todo `2026-10-09-176-browser-keeps-a-stale-entity-after-an-administrators-change.md`]

**Root cause.**
- The entity-level `+layout.server.ts` reads only `params.entityType` and `params.entityId`, has no dependency key, and is guarded by `layout.tracking.test.ts` to read nothing else.
- `contestantCtx.nominations` is `$derived(page.data.contestantUserData?.nominations)` (contestantContext.svelte.ts:128), and `taskState` reads it (lines 206–235).
- The layout effect re-inits `userData` only when `data` changes.
- In-app navigations inside the entity make no server request at all today (only `preview` has a page server load; `(nominated)` makes one on group entry).

[VERIFIED: codebase read]

**Existing mechanism to copy.** `rereadPageData()` (`lib/contestant/utils/rereadPageData.ts`) calls `invalidateAll()`, and the nomination editor's save does the same. `userData.init` keeps the draft when the key is the same entity (entityUserDataState.svelte.ts:271–282), so reruns are draft-safe. [VERIFIED]

**Recommended implementation.**
1. Export `CONTESTANT_ENTITY_DEPENDENCY` (a string such as `'app:contestant-entity'`) from a small module under `$lib/contestant/`. Phase 201 can then `invalidate()` it instead of `invalidateAll()`.
2. In the entity-level load: `export async function load({ depends, fetch, locals, params, parent })` with `depends(CONTESTANT_ENTITY_DEPENDENCY)` as its first statement. Update the docblock and the tracking test: it records `eventReads`, so `depends` becomes an expected member. Assert it is called with the key, and keep the "no tracked url, no route, two params only" assertions.
3. In the entity `+layout.svelte`: `afterNavigate(({ type, from, to }) => { … invalidate(CONTESTANT_ENTITY_DEPENDENCY) })` under the filter in the diagram. `afterNavigate` and `invalidate` come from `$app/navigation`; the test mock at `src/lib/testing/__mocks__/app-navigation.ts` already exports both. Same-entity test: `from?.params?.entityId === to?.params?.entityId && from?.params?.entityType === to?.params?.entityType`, both defined.
4. The apply-if-changed guard in the existing `$effect`: keep the last applied question data and user data as serialized snapshots (or a cheap signature) in plain non-reactive variables. Skip `setDataRoot(... provideQuestionData)` when the questions are equal, and skip `userData.init` when user data and userId are equal. Keep the `untrack` around `init`.
5. **Decision for the planner [ASSUMED]:** skip param-only navigations of the question page (`to.route.id === from.route.id`), so the answering flow keeps its current load profile (LOAD-06 in Phase 207). The cost: the menu opened on a question page stays stale until the candidate leaves the question pages. If the operator reads "next navigation" strictly, drop this filter. The guard then keeps the extra refreshes churn-free, at one background request per answer.
   **RESOLVED (revision 1): the strict reading is chosen; the filter is dropped.** FIX-05 and SC1 say "on their next navigation" with no exception, so question → question navigations invalidate too, and the apply-if-changed guard keeps identical data from re-applying (199-01 DISC-05-A).

**Red-first tests.**
- Unit, `layout.svelte.test.ts`: mock `$app/navigation` with spies, capture the `afterNavigate` callback, and call it with fake `{ type: 'link', from, to }`. Assert `invalidate` is called with the key for home → nominations of the same entity, and for question A → question B of the same entity (strict reading, see A1), and not for `type: 'enter'` or another entity. Red today: no callback is registered.
- Unit, `layout.tracking.test.ts`: assert `depends` is called with the key. Red today.
- Unit (guard): a second identical `data` does not call `setDataRoot` or `init` again. A changed `data` calls both.
- E2E, project `perm-unnominated-entities` (perm chain; dataset helpers in `tests/tests/fixtures/contestant/perm-unnominated-entities.ts`: `setNominationState`, `setAnswers`, `setOrganizationName`). A new test, for example: "follow: a nomination the administrator adds while the home is open is shown after the next in-app navigation, with no full load". Steps: `setNominationState(…,'none')`, open home, `setNominationState(…,'pending')`, `navMenu.openNominations()` (in-app), expect the card listed as pending; then `navMenu.goHome()` and expect the profile entry open. Red today: the view shows the empty state. Add a removal variant (nominated → none: after an in-app navigation the profile entry is closed), and an entity variant with `setAnswers` (the questions badge or count on the home follows).
- Existing tests that **must keep passing**, and whose titles assume a stale browser: "gate: an entry the browser still shows open is redirected to home…" and "preview: a browser that still shows the entry open is sent home by the server". Both still hold, because no navigation happens between the admin change and the click. Also re-run `perm-contestant-nominations` (its `follow:`/`stale:`/`closing:` tests depend on reruns) and `contestant-journey`.

### FIX-06: unhandled TypeError in `Input` for an ordered multiple-choice input with no value

**Reproducing condition (reproduced in this session).** Mount `Input` through a parent that spreads a `$derived` props object (as `QuestionInput` does: `<Input {...allProps} />`) with `type: 'select-multiple', ordered: true, options` and no `value`. Mount: 0 errors. Change any prop of the spread object: `TypeError: Cannot read properties of undefined (reading 'map')`. [VERIFIED: scratch vitest run with the frontend `vitest.config.ts`, Svelte 5.57.1]

**Root cause.** `ensureValue()` sets `value = []` only at init and in `handleChange`. `value` is `$bindable()` with no fallback and is not bound by `QuestionInput`, so when the parent's spread object changes, Svelte drops the child's local `[]` and `value` becomes the parent's `undefined`. The effect at `Input.svelte:244–255` then does `(value as Array<Id>).map(...)`; the unordered branch `.includes` would throw the same way. On the profile, the spread re-derives whenever `userData.current` changes (`answer = userData.current?.entity.answers?.[question.id]` in `profile/+page.svelte:437`), for example after the portrait upload in the journey's step 13. [VERIFIED: code read + repro]

**Fix.** Inside the effect: `const ids: Array<Id> = Array.isArray(value) ? (value as Array<Id>) : [];`. The ordered branch maps then filters out unknown ids, because the comment's "we checked it above" is false after a prop reset: `ids.map((v) => options.find((o) => o.id === v)).filter((o): o is AnyChoice => o != null)`. The unordered branch uses `ids.includes`. Keep the local-first write pattern (no read of `selectedOptions` in the effect). Keep it minimal: Phase 205 (UX-04) extends this input.

**Red-first tests.**
- Component (jsdom): a harness component with a `$state`-driven derived spread, as in the repro. Mount, change a prop, `flushSync()`, and assert nothing throws and the options list still renders. Cover ordered and unordered. Follow the mocks of `Input.svelte.test.ts` (`vi.mock('$lib/contexts/component', …)`). The harness `.svelte` file must live inside `apps/frontend/src` (for example beside the test) so that aliases resolve.
- E2E, project `contestant-journey`: register `page.on('pageerror')` before step 12. After step 13's save, assert that no collected error matches `/reading 'map'/` (or no pageerror at all). The journey's fresh candidate has no answer to `[qu-info-multipleChoiceCategorical]`, so this is red today. Confirm red before the fix; whether Svelte's effect error reaches `window` as an uncaught error in Chromium is [ASSUMED] from the vite "[Unhandled error]" forward. If it is not red, fall back to asserting on the forwarded console error line. `tests/tests/fixtures/shared/forensicCapture.fixture.ts` shows the listener pattern.
- After the fix: check the dev-server log of the closing full run for the line (the todo's acceptance).

### FIX-07: multiple-text row 8 px wider than a 320 px viewport

**Reproducing condition.** The base dataset's candidate (`STORAGE_STATE`), profile, question `[qu-info-multipleText]` (`multiple-text-multilingual`), at a 320 px viewport: `documentElement.scrollWidth − clientWidth = 8`. It is 0 at 390 and 1280. [CITED: todo `2026-10-09-175-multiple-text-row-overflows-a-320px-profile-by-8px.md`, measured in runs `175-12-overflow-probe*`]

**Root cause.** Row of `MultipleTextPart.svelte` = language label (64 px + 20 px margin, `opacity-0` but still taking space while translations are hidden) + field (min 48 px) + a non-shrinking group of three 56 px icon buttons (172 px) = 308 px in a 280 px column. [CITED: todo boxes] With translations **shown**, the label is visible and the same overflow applies to the displayed-locale row (`localeIndex === 0` carries the buttons). So fixing only the hidden label is not enough. [VERIFIED: template read]

**Operator direction (2026-10-10, quoted in the todo):** "Change inputs to render on two rows within narrow containers" and "Remove left margin from multiple text inputs (or what looks like a margin)". The todo reads both as required.

**Recommended implementation.**
1. Hidden label: replace `class:opacity-0={!isTranslationsVisible}` with a class that takes no space but keeps the label in the accessibility tree, such as `sr-only`. The field's `aria-labelledby` references `{id}-label-{index}-{locale}`, so the label must not be removed from the DOM. The opacity transition is lost; accept that, or animate only when visible.
2. Narrow containers: make the row list a container (`@container` on the part's root `div`). Let each row lay out as a field line with the button group below it under a container-width threshold, for example `flex flex-wrap` with the field `min-w-0 grow basis-full @min-[22rem]:basis-0` and the button group `ms-auto`. Pick the threshold with this arithmetic: one line needs label (84, when shown) + gap 8 + a readable field (≥ 128 suggested; the todo notes a 48 px field shows 3 letters) + gap 8 + buttons 172. That is ≈ 400 px with the label shown and ≈ 316 px without. The buttons stay 44 px+ targets (`min-h-touch min-w-touch` in Button). Tailwind v4 container sizes are not overridden in `app.css` (only `--max-width-*` and `--min-width-*` are), so `@sm:` etc. resolve to the stock 24rem…; arbitrary `@min-[Nrem]:` is the explicit choice. [VERIFIED: theme.css, app.css]
3. Re-measure at 1280 px (no layout change on wide screens), as the todo asks.

**Red-first test.** Assert where it was found: the base candidate's profile at 320 px, once with translations hidden and once after pressing the question's `multilingual-toggle`, with `contestantProfilePage.expectFitsViewport()` (→ `geometry.expectNoHorizontalOverflow()`). The natural home is the existing `signed in, ${width}px wide` describe of `tests/tests/specs/contestant/contestant-entry-phone.spec.ts`, which already runs at 320 and 390 under `STORAGE_STATE` (base candidate) and writes nothing. Alternative: add a multipleText info question to `packages/dev-seed/src/templates/e2e/perm/perm-organization-editing.ts`, whose phone tests already call `expectFitsViewport`; that changes a dataset other tests read. Red today at 320 (8 px). Phase 206 also works on 320 px fit (I18N-11) and may touch `contestant-entry-phone`, but it is a later wave.

### FIX-08: navigation drawer does not close on Escape

**Reproducing condition.** Open the drawer (focus moves to `#drawerCloseButton` after 50 ms) and press Escape: nothing happens. Measured in the contestant app (still open after 5 s). Voter and admin share `Layout.svelte`. [CITED: todo `2026-10-06-173-nav-drawer-does-not-close-on-escape.md`; VERIFIED: no `keydown`/`Escape` in `lib/layouts`]

**Fix.** In `Layout.svelte`, add `<svelte:window onkeydown={handleKeydown} />` with:
```ts
function handleKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !isDrawerOpen || e.defaultPrevented || hasOpenDialog()) return;
  e.preventDefault();
  closeDrawer(); // sets isDrawerOpen = false and focuses drawerOpenElement (already tested for the other close paths)
}
```
- Use **window**, not document. ModalContainer and DrawerHost listen on `document` and `preventDefault()` when they take Escape. The Layout mounts first, so a document listener of its own would run *before* theirs; a window listener runs after them in the bubble phase, so `defaultPrevented` is meaningful. [VERIFIED: ModalContainer.svelte:102–110, DrawerHost.svelte:119–125; DOM bubble order]
- A modal held open (`holdOpen`) does not `preventDefault`. Add `export function hasOpenDialog(): boolean { return stack.length > 0; }` to `openDialogs.ts` and guard on it, so a drawer never closes under an open modal.
- Leave the a11y judgement in the todo ("decide in an accessibility review") as settled by the requirement itself: FIX-08 states the behaviour.

**Red-first tests.**
- Component: extend `Layout.svelte.test.ts` (the fake contexts, fake timers and `openFromMenuButton()` helper exist). Open, dispatch `new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })` on `document.activeElement`, `flushSync()`, and assert `aria-expanded="false"` on the menu button and `document.activeElement === menuButton`. Negative cases: Escape with the drawer closed does nothing; an Escape already `defaultPrevented` does not close it.
- E2E: in `contestant-journey.spec.ts` turn the two `page.keyboard.press('Escape')` calls (lines 401, 938) into close-and-focus assertions, through a new `navMenu` step such as `closeNavByEscape()` that asserts the drawer hidden and focus on `nav-menu-toggle`. Update `closeNav()`'s comment, which states that Escape does not close the drawer. Red today.
- Also re-run `perm-1e1cg1co` and `perm-disable-election-1co`: they press Escape after opening the menu, and their later steps will now run with the drawer closed.

### FIX-09: InfoAnswer link list renders each item as the whole answer

**Root cause (verified).** In `InfoAnswer.svelte`, `formatLinkListItem(link)` is the per-item `map` of `question.formatAnswer`, but its first line is `link = checkUrl(question.formatAnswer({ answer }))`, which re-formats the **whole** answer with the default `', '` separator. For two links, `checkUrl('https://a.fi, https://b.fi')` parses as `http://https://…`, host `https`, no dot → `undefined` → every item renders `''`. For one link it works by accident. [VERIFIED: node probe of `new URL`; `formatMultipleTextAnswer` maps each trimmed item, packages/data/src/utils/formatAnswer.ts]

**Fix.** `function formatLinkListItem(item: string): string { const link = checkUrl(item); … }`. The signature then matches `map?: (item: string) => string`.

**Secondary finding [VERIFIED].** The item HTML goes through `sanitizeHtml` (DOMPurify `USE_PROFILES.html`), which **strips `target="_blank"`**; `rel` and `class` survive. Link-list links therefore open in the same tab, while the single `link` subtype (Svelte markup) opens a new tab. Not required by FIX-09. Either leave it, or render the list as Svelte markup (`{#each}` over the items, collected by the same `map`) for consistency; this is the planner's call (Open Question 2).

**Data note.** No seeded dataset has a `linkList` question (`git grep linkList` → only InfoAnswer); `questions.subtype` is a text column, so a dataset could carry one.

**Red-first test.** New component test `InfoAnswer.svelte.test.ts`. Build `new MultipleTextQuestion({ root: new DataRoot(), data: { id: 'links', type: 'multipleText', subtype: 'linkList', name: 'Links', categoryId: 'c' } })` (pattern: `lib/contestant/tasks/unanswered.test.ts`), mock `$lib/contexts/component`, and mount with `answer = { value: ['https://a.example.org', 'https://b.example.org'] }`. Assert two `<a>` elements with distinct `href`s and texts "Example"/… (from `getLinkText`). Add a one-link control and an invalid-item case (skipped, not breaking the others). Red today: 0 anchors for two links. E2E is optional; it would need a linkList question in a voter dataset, which shifts question counts other specs pin. Targeted run: the voter projects that open entity details (`voter-journey`) and `contestant-journey` (preview), because InfoAnswer serves them.

### FIX-10: missing translation params render "undefined" or a raw `{placeholder}`

**Root cause (verified).**
- Paraglide path: compiled messages interpolate `${i?.name}`, so an omitted param prints `undefined` (e.g. `src/lib/paraglide/messages/results_candidate_numshown1.js`). Date inputs go through `registry.datetime(locale, i?.x, …)` → `new Date(undefined)` → `RangeError` → the wrapper's catch returns the **key**. Messages affected: `dynamic.info.dateInfo`, `privacy.dataConsentIntro.denied`/`granted`.
- Override path (`overrides.ts` `getOverride`): with no params it returns the template raw, so `{name}` is visible. With params missing one argument, `IntlMessageFormat.format` throws ("context variable … was not provided") and the catch returns the raw template.

[VERIFIED: compiled output and node probes]

**Fix (runtime fill; satisfies "shown by a test over a message with an omitted parameter").**
- Paraglide path: pass `withEmptyDefaults(params)` to `messageFn`. That is a `Proxy` over `params ?? {}` whose `get` returns `''` for any **string** key whose value is `null`/`undefined`, and the real value otherwise. Do not intercept symbols or `then`. Compiled code only does `i?.x` reads and `===` selector comparisons, so `''` falls through to the `other` variant: "{numShown} candidates" becomes " candidates", never "undefined". [VERIFIED: compiled message shape]
- Override path: parse once (`new IntlMessageFormat(template, locale)`), collect the argument names from `getAst()` (recursing into plural/select options), and fill each missing one with `''` before `format`. If the AST has no arguments, return the template unformatted as today, so a literal apostrophe in a plain override is not reinterpreted. On a parse or format error, **return `undefined` so `t()` falls back to the Paraglide message** (log at debug), instead of the raw template. That is a behaviour change; existing test `overrides.test.ts` › "getOverride returns raw template on ICU parse error" pins the old value and must be rewritten deliberately, as its comment demands an exact value.
- ICU edge cases [VERIFIED: probes]: plural with `''` → "0 items" (`# ` prints 0); select with `''` → `other`; date with `''` → **epoch** ("1/1/70"). For date/time arguments, prefer falling back to Paraglide (or treating a missing date as an error → fallback) over printing 1970.
- Typing per key from Paraglide's generated `*Inputs` typedefs (the todo's other option) is a much larger change: every params call site plus dynamic keys through `assertTranslationKey`. It does not by itself satisfy the runtime test. Leave it out, or note it as a deferred improvement.

**Red-first tests.**
- New `lib/i18n/tests/wrapper.test.ts`: `vi.mock('$lib/paraglide/messages', () => ({ 'test.greeting': (i?: Record<string, unknown>) => \`Hello ${i?.name}!\` }))`, a faithful copy of the compiled shape (the global stub in `testing/__mocks__/paraglide-messages.ts` is a default-export Proxy, and the wrapper's namespace import never sees its keys). Assert `t('test.greeting' as TranslationKey)` does not contain `undefined` and equals `'Hello !'`. Red today.
- Override tests: a missing argument → no `{name}` in the output; no params on a template with an argument → no raw placeholder; plural with the argument missing → no throw, no raw template; parse error → `undefined` (falls back).
- Optional catalogue-wide guard: in `compiledMessages.test.ts` style, call every real compiled message in every locale with `withEmptyDefaults({})` and assert no output contains `undefined` or `{`, excluding the three datetime messages or asserting that they throw. This needs `paraglide:compile` output (the test already handles its absence).

## Common Pitfalls

### Pitfall 1: forcing reruns by tracking `url`
**What goes wrong:** Every navigation, question → question included, blocks on a server round trip through the whole parent chain, and the data root's question objects are replaced after every render.
**How to avoid:** Use a `depends` key with `afterNavigate` → `invalidate`, plus the apply-if-changed guard.
**Warning signs:** `layout.tracking.test.ts` would need its URL assertions inverted.

### Pitfall 2: invalidating inside `beforeNavigate` / `onNavigate`
**What goes wrong:** The navigation is silently cancelled (token replaced).
**How to avoid:** Use `afterNavigate` only, or `goto(url, { invalidate: [key] })` for programmatic navigations.

### Pitfall 3: a background refresh that fails replaces the page
**What goes wrong:** If the rerun answers `entityReadFailed` or invalid question data, the entity layout swaps its children for `<ReadFailure>`. The profile page unmounts, and staged image or name edits are lost; answer drafts persist in localStorage.
**How to avoid:** Decide whether a refresh failure should keep the last good data and log instead (Open Question 1). Test it with a failing `getEntityUserData` on the second load.

### Pitfall 4: identical data re-applied resets `Input` props
**What goes wrong:** New question objects or a new `userData.current` re-derive `QuestionInput` props. That resets `Input`'s non-bound bindable `value`: the FIX-06 crash path, and lost uncommitted text.
**How to avoid:** Apply only what changed. Land FIX-06 so the reset is at least safe.

### Pitfall 5: removing the hidden language label from the DOM
**What goes wrong:** `aria-labelledby` points at a missing id, and the field loses the language part of its name.
**How to avoid:** Use `sr-only` (or `hidden` plus `aria-label`), not `{#if}`.

### Pitfall 6: document-level Escape listener in the Layout
**What goes wrong:** It runs before the modal's own listener, so the drawer and the modal close together.
**How to avoid:** Use `<svelte:window>` plus a `defaultPrevented` / `hasOpenDialog()` guard.

### Pitfall 7: Escape presses in other specs
**What goes wrong:** `perm-1e1cg1co`, `perm-disable-election-1co` and `contestant-journey` press Escape with the drawer open. Their later steps now run with it closed, so they may need to reopen it.
**How to avoid:** Run those projects in FIX-08's targeted run.

### Pitfall 8: the override test that pins raw-template output
**What goes wrong:** FIX-10 turns `overrides.test.ts` red by design.
**How to avoid:** Rewrite the case in the same commit and state the behaviour change in the plan. A red test left behind is not acceptable.

### Pitfall 9: the FIX-06 E2E listener may not see the error
**What goes wrong:** If Svelte's effect error never reaches `window`, `pageerror` stays silent and the test is not red first.
**How to avoid:** Run the test against unmodified source first. If it is green there, switch to the console-error transcript.

## Code Examples

### SvelteKit dependency key + client invalidation (pattern)
```ts
// +layout.server.ts — Source: SvelteKit load API (depends), verified against @sveltejs/kit 2.70.3 types
export async function load({ depends, fetch, locals, params, parent }) {
  depends(CONTESTANT_ENTITY_DEPENDENCY);
  // ...unchanged stages
}
```
```svelte
<!-- +layout.svelte -->
<script lang="ts">
  import { afterNavigate, invalidate } from '$app/navigation';
  afterNavigate(({ type, from, to }) => {
    if (type === 'enter' || !from || !to) return;
    const sameEntity =
      from.params?.entityType === to.params?.entityType && from.params?.entityId === to.params?.entityId;
    if (!sameEntity) return;
    void invalidate(CONTESTANT_ENTITY_DEPENDENCY);
  });
</script>
```

### Missing-param fill (Paraglide path)
```ts
function withEmptyDefaults(params: Record<string, unknown> = {}): Record<string, unknown> {
  return new Proxy(params, {
    get(target, key) {
      if (typeof key !== 'string') return Reflect.get(target, key);
      const value = Reflect.get(target, key);
      return value == null ? '' : value;
    }
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Tailwind container queries via plugin | Built into Tailwind v4 (`@container`, `@sm:`, `@min-[…]:`) | Tailwind 4.0 | No plugin needed [VERIFIED: installed theme.css] |
| `invalidateAll()` after every write | Scoped `depends` keys | SvelteKit 1+ | FIX-05's key lets Phase 201 narrow its `invalidateAll` |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Skipping question → question navigations in FIX-05 satisfies "next navigation" | FIX-05 step 5 | RESOLVED (revision 1): read strictly; the filter is dropped (one background request per answer, churn-free because of the guard) |
| A2 | A Svelte effect error reaches Chromium as an uncaught `pageerror` | FIX-06 E2E | The E2E would not be red first; use the console transcript instead |
| A3 | Falling back to the Paraglide message on an override format error is the right behaviour (instead of the raw template) | FIX-10 | A deployment whose override is broken shows the default text instead of its custom text |
| A4 | Threshold ≈ 22rem for the multi-text row's two-line layout | FIX-07 | Visual only; adjust after the 320/390/1280 measurement |
| A5 | `contestant-entry-phone`'s signed-in describe is an acceptable home for a profile-width test | FIX-07 | The project's scope is entry screens; the alternative is a dataset change in perm-organization-editing |

## Open Questions (RESOLVED)

1. **Should a failed background refresh (FIX-05) keep the last good data?**
   - Known: today any rerun failure swaps the page for `ReadFailure` (the same as `invalidateAll` after a save).
   - Recommendation: keep the last good data when the rerun was triggered by `afterNavigate` and the previous state was resolved, log the failure, and test it.
   - RESOLVED: yes, as recommended (199-01 DISC-05-B): while an `afterNavigate` refresh is in flight and resolved data is shown, a `readFailed`/`error` result keeps the last good data and logs; first entry, an entity change and `rereadPageData` still show the read-failure view. "In flight" is a plain counter raised from the navigation until one `tick()` after `invalidate` settles, because SvelteKit sets the new data before the promise settles and the re-derive happens in the next flush (revision 1). Pinned by a component test that drives the real invalidate → data → settle order through a mocked `invalidate`.
2. **FIX-09: keep `@html` (links lose `target="_blank"`) or render with Svelte markup?**
   - Recommendation: the minimal fix pins the requirement. Convert to markup only if the planner wants consistency with the single-link subtype.
   - RESOLVED: keep `@html` with per-item `checkUrl` and `sanitizeHtml` (199-05); hostile-item tests pin the sanitising path. Same-tab opening of link-list links is the subtype's existing behaviour and outside FIX-09.
3. **FIX-05 scope of "entity change":** besides nominations, should the admin-changed entity name and confirmed flag be E2E-asserted?
   - Recommendation: one nomination test (add and remove) and one `setAnswers` test. Add a name test only if the menu title assertion is cheap (`navMenu.expectEntityGroupTitle`).
   - RESOLVED: three `follow:` tests — nomination added, nomination removed, answers changed (questions badge) (199-01 DISC-05-C). No name test.

Assumptions resolved in the plans: A1 → the strict reading is chosen (revision 1, orchestrator decision): no route filter, so every same-entity navigation other than `enter` invalidates, question → question included; the apply-if-changed guard keeps identical data from re-applying, and a `follow:` E2E test pins the question → question case (199-01 DISC-05-A). A2 → the journey assertion starts on `pageerror` and switches to the console line if not red first (199-02). A3 → fall back to the Paraglide message on an override error; a missing date/time argument also falls back (199-06 DISC-10-A/B). A4 → `@min-[22rem]:`, re-measured at 320/390/1280 (199-03 DISC-07-A). A5 → `contestant-entry-phone` signed-in describe (199-03 DISC-07-B). FIX-08 Term question → `Term.svelte` is not changed (199-04 DISC-08-B).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | unit tests, build | ✓ | 24.21.0 | — |
| Yarn | workspace scripts | ✓ | 4.18.1 | — |
| Docker / Supabase | every E2E run | ✗ (not started) | — | `openvaa-stack-up` from the repo root (installed at /usr/local/bin) |
| Paraglide compiled output | optional catalogue-wide FIX-10 test | ✓ (`apps/frontend/src/lib/paraglide/` present, gitignored) | — | `yarn workspace @openvaa/frontend paraglide:compile` |

**Missing dependencies with no fallback:** none.
**Missing with fallback:** Docker. Start it with `openvaa-stack-up` before each plan's browser proof.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest 5.0.2 (jsdom, `globals: true`) for unit and component tests; Playwright 1.63.0 for E2E |
| Config file | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run command | `cd apps/frontend && yarn vitest run <path>` (e.g. `src/lib/components/input/Input.selectMultiple.svelte.test.ts`) |
| Full unit command | `yarn test:unit` |
| Targeted E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-<plan>-<project> --no-db-reset --no-watch --project <p>` |
| Full suite (final plan only) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-final --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| FIX-05 | `afterNavigate` invalidates the key on every navigation inside one entity (question → question included), not on enter or another entity | component | `yarn vitest run "src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.svelte.test.ts"` | ✅ extend |
| FIX-05 | load calls `depends(key)`; still no tracked url, no route | unit | `yarn vitest run ".../[entityId=uuid]/layout.tracking.test.ts"` | ✅ extend |
| FIX-05 | admin adds or removes a nomination → shown after an in-app navigation | E2E | `--project perm-unnominated-entities` | ✅ spec, ❌ new tests |
| FIX-06 | prop change after mount with no value does not throw (ordered + unordered) | component | `yarn vitest run src/lib/components/input/Input.selectMultiple.svelte.test.ts` | ❌ Wave 0 |
| FIX-06 | journey profile steps raise no pageerror | E2E | `--project contestant-journey` | ✅ extend |
| FIX-07 | base candidate's profile fits 320 and 390, translations hidden and shown | E2E | `--project contestant-entry-phone` | ✅ spec, ❌ new tests |
| FIX-08 | Escape closes, focus returns, guarded by modal | component | `yarn vitest run src/lib/layouts/main/Layout.svelte.test.ts` | ✅ extend |
| FIX-08 | Escape closes the contestant drawer in a browser | E2E | `--project contestant-journey` (+ `perm-1e1cg1co`, `perm-disable-election-1co` regression) | ✅ extend |
| FIX-09 | two links → two anchors with distinct hrefs | component | `yarn vitest run src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` | ❌ Wave 0 |
| FIX-10 | omitted param → no "undefined" (Paraglide shape), no raw `{x}` (override) | unit | `yarn vitest run src/lib/i18n/tests/wrapper.test.ts src/lib/i18n/tests/overrides.test.ts` | ❌ wrapper / ✅ overrides (rewrite one case) |

### Sampling Rate
- **Per task commit:** the touched test files with `yarn vitest run <paths>` (< 30 s), plus `yarn workspace @openvaa/frontend check` (svelte-check) for the `.svelte` edits.
- **Per plan:** each new or rewritten E2E test red first, then green, in its one project; one targeted green run per affected project after the plan's last code commit; record the test-count deltas.
- **Phase gate:** one complete full-suite run in the final plan (after Phase 197 is green), judged against the last full run with the summed deltas; then scan the run's dev-server log for the FIX-06 `reading 'map'` line (expect 0).

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts` + a harness `.svelte` under `apps/frontend/src` (FIX-06)
- [ ] `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts` (FIX-09)
- [ ] `apps/frontend/src/lib/i18n/tests/wrapper.test.ts` (FIX-10)
- No framework install needed.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no (FIX-05 reruns run on the existing cookie session; nobody is signed out) | `event.locals.supabase` per request |
| V4 Access Control | yes, indirectly (FIX-05) | Unchanged: the server loads re-check membership (`entities.find`) and the RLS-bound reads on every rerun; the client only asks for a rerun |
| V5 Input Validation / Output Encoding | yes (FIX-09, FIX-10) | `checkUrl` (http/https only, domain with a dot) + `sanitizeHtml` (DOMPurify) for `@html`; FIX-10 fills only `''`, never interpolates an unescaped value into HTML |
| V6 Cryptography | no | — |

| Threat Pattern | STRIDE | Mitigation |
|----------------|--------|------------|
| XSS through link-list items (`@html`) | Tampering | Keep `checkUrl` per item **and** `sanitizeHtml` on the joined HTML; `javascript:` is refused by `allowedProtocols`. Svelte markup would remove the `@html` surface entirely |
| Override template injection | Tampering | Overrides are admin-authored; `t()` output rendered with `@html` elsewhere (e.g. `contactSupportLink`) stays as it is today; the fill adds empty strings only |
| Stale authorisation in the browser (FIX-05) | Elevation | Already mitigated server-side: `(nominated)` and preview loads await `parent()` and redirect; FIX-05 makes the browser copy follow |

## Sources

### Primary (HIGH confidence)
- Codebase reads: the entity-level and `(nominated)` server loads, the entity `+layout.svelte`, `contestantContext.svelte.ts`, `entityUserDataState.svelte.ts`, `Input.svelte`, `QuestionInput.svelte`, profile `+page.svelte`, `MultipleTextPart.svelte`, `shared.ts`, `Layout.svelte` and its test, `ModalContainer.svelte`, `DrawerHost.svelte`, `openDialogs.ts`, `InfoAnswer.svelte`, `links.ts`, `sanitize.ts`, `lib/i18n/wrapper.ts`, `overrides.ts` and their tests, compiled Paraglide messages, `app.css`
- `node_modules/@sveltejs/kit/src/runtime/client/client.js` (2.70.3): `invalidate`, `_invalidate`, `has_changed`, the `navigate` token checks, `goto({ invalidate })`
- `node_modules/tailwindcss/theme.css` (4.3.3): container sizes
- Scratch vitest reproduction of FIX-06 (scratchpad, deleted from scope; not in the repo)
- Node probes: `new URL` on the joined link string; DOMPurify on `target`; IntlMessageFormat on missing, plural, select and date args and its AST
- Pending todos named by REQUIREMENTS.md (six files under `.planning/todos/pending/`); GitHub issues #518 and #514 (REST)

### Secondary (MEDIUM)
- The todo measurements for FIX-07 (probe runs `175-12-overflow-probe*`, screenshots in `.planning/todos/pending/assets/`)

### Tertiary (LOW)
- None relied on. tailwindcss.com was not reachable from this session (DNS blocked); container-query facts come from the installed package.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH, all installed and versions read.
- Architecture: MEDIUM for FIX-05 (source-read mechanism, not browser-run); HIGH for the others.
- Pitfalls: HIGH for 2, 4, 6, 8 (source or probe verified); MEDIUM for 1, 3, 9.

**Research date:** 2026-11-28
**Valid until:** 2026-12-28 (stable stack; re-check if SvelteKit is bumped past 2.70)
