# Phase 199: Correctness Fixes - Pattern Map

**Mapped:** 2026-11-28
**Files analyzed:** 24 (12 source, 12 test/fixture), all from `199-RESEARCH.md` § Component responsibilities / files per fix
**Analogs found:** 23 / 24 (FIX-07's container query has no in-repo analog)

All frontend paths below are relative to `apps/frontend/src/` unless they start with `tests/` or `apps/`. `E` = `routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]`.

## File Classification

| New/Modified File | Fix | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|---|
| `E/+layout.server.ts` (modify: `depends`, docblock) | FIX-05 | server load | request-response | itself (lines 1-75) + `routes/contestant/(protected)/[...]/(nominated)/+layout.server.ts` docblock | exact (self) |
| `E/+layout.svelte` (modify: `afterNavigate`, apply-if-changed guard) | FIX-05 | layout component | event-driven | itself (lines 63-78) + `routes/+layout.svelte:170-176` (`afterNavigate` usage) | exact |
| `lib/contestant/utils/entityDependency.ts` (new constant) | FIX-05 | utility/config | — | `lib/contestant/utils/rereadPageData.ts` (sibling module, docblock + TSDoc shape) | role-match |
| `E/(nominated)/+layout.server.ts` (docblock only) | FIX-05 | server load | request-response | itself, line 11 | exact (self) |
| `E/layout.tracking.test.ts` (extend) | FIX-05 | test (unit) | request-response | itself (lines 77-104) + `routes/contestant/(protected)/loadTracking.testUtils.ts:74-99` | exact |
| `E/layout.svelte.test.ts` (extend) | FIX-05 | test (component) | event-driven | itself + `lib/dynamic-components/logoutButton/LogoutButton.svelte.test.ts:24-53` (capturing `afterNavigate` callbacks) | exact |
| `tests/tests/specs/perm/perm-unnominated-entities.spec.ts` (new tests) | FIX-05 | E2E spec | request-response | itself, lines 134-144 and 632-645 | exact |
| `lib/components/input/Input.svelte` (effect lines 246-255) | FIX-06 | component | transform (reactive) | itself | exact (self) |
| `lib/components/input/Input.selectMultiple.svelte.test.ts` (new) | FIX-06 | test (component) | event-driven | `lib/components/input/Input.focusReturn.svelte.test.ts` (OPTIONS, mocks) + `Input.svelte.test.ts:14-78` | exact |
| harness `.svelte` beside the test (new, e.g. `lib/components/input/__tests__/SpreadInputHarness.svelte`) | FIX-06 | test harness | event-driven | `lib/contexts/filter/__tests__/FilterContextHarness.svelte` + `QuestionInput.svelte:134-137` (the spread to mimic) | role-match |
| `tests/tests/specs/contestant/contestant-journey.spec.ts` steps 12-13 (pageerror) | FIX-06 | E2E spec | event-driven | `tests/tests/fixtures/shared/forensicCapture.fixture.ts:40-58` | role-match |
| `lib/components/input/parts/MultipleTextPart.svelte` | FIX-07 | component (CSS) | — | itself lines 192-253; `sr-only` use in `parts/ImagePart.svelte:86` | partial (no `@container` anywhere in the repo) |
| `tests/tests/specs/contestant/contestant-entry-phone.spec.ts` (signed-in describe) | FIX-07 | E2E spec | request-response | itself lines 212-222 | exact |
| `tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts` (maybe a step to open a question's translations) | FIX-07 | E2E fixture | — | `tests/tests/fixtures/shared/multilingualTextFieldFixture.fixture.ts:69-74` (`openTranslations`) | exact |
| `lib/layouts/main/Layout.svelte` | FIX-08 | layout component | event-driven | `lib/components/term/Term.svelte:88-95` (`<svelte:window onkeydown>` Escape) + `lib/components/modal/ModalContainer.svelte:99-110` | exact |
| `lib/components/modal/openDialogs.ts` (add `hasOpenDialog`) | FIX-08 | utility | — | itself lines 29-36 (`isTopmostDialog`) | exact |
| `lib/layouts/main/Layout.svelte.test.ts` (extend) | FIX-08 | test (component) | event-driven | itself lines 123-154 | exact |
| `tests/tests/fixtures/shared/navMenu.fixture.ts` (`closeNavByEscape`, `closeNav` comment) | FIX-08 | E2E fixture | — | itself lines 68-69 (interface), 154-158 (`closeNav`) | exact |
| `tests/tests/specs/contestant/contestant-journey.spec.ts` lines 401, 938 | FIX-08 | E2E spec | — | itself | exact |
| `lib/components/infoAnswer/InfoAnswer.svelte` | FIX-09 | component | transform | itself lines 37-49, 78-85 | exact (self) |
| `lib/components/infoAnswer/InfoAnswer.svelte.test.ts` (new) | FIX-09 | test (component) | transform | `lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts:1-60` + `lib/contestant/tasks/unanswered.test.ts:152-161` | role-match |
| `lib/i18n/wrapper.ts` | FIX-10 | utility | transform | itself lines 19-37 | exact (self) |
| `lib/i18n/overrides.ts` | FIX-10 | utility | transform | itself lines 25-38 | exact (self) |
| `lib/i18n/tests/wrapper.test.ts` (new) + `lib/i18n/tests/overrides.test.ts` (rewrite one case) | FIX-10 | test (unit) | transform | `lib/i18n/tests/overrides.test.ts` (whole file) + `lib/contestant/utils/rereadPageData.test.ts:1-13` (hoisted `vi.mock`) | exact |

## Pattern Assignments

### FIX-05 — `E/+layout.server.ts` (server load, request-response)

**Analog:** itself. Current signature and first stage (lines 27-31):
```ts
export async function load({ fetch, locals, params, parent }) {
  // Stage 1: the parent, which decides whether an entity is read at all.
  const parentData = await parent();
  if (parentData.gate !== null) return {};
  const { entities } = parentData;
```
Change: add `depends` to the destructure and call `depends(CONTESTANT_ENTITY_DEPENDENCY)` as the first statement (before `await parent()`), importing from `$lib/contestant/utils/entityDependency`. Import order follows lines 18-25 (`@openvaa/*`, `@sveltejs/kit`, then `$lib/...` alphabetical).

**Docblock lines that become false and must be rewritten (comment hygiene: describe code as it is, no history):**
- line 13: "...so it reruns when the selected entity changes and not on a navigation between the pages of one entity. It takes `fetch`, `locals`, `params` and `parent` from the request event and nothing else."
  New text must state: it also registers the dependency key, reruns when the key is invalidated, and takes `depends`, `fetch`, `locals`, `params`, `parent`.
- `E/(nominated)/+layout.server.ts` line 11: "...so it runs once per entry to the group and not again on a navigation between two pages of the group." — becomes false because it awaits `parent()` and reruns whenever the entity load reruns.

### FIX-05 — `E/+layout.svelte` (layout, event-driven)

**Analog:** itself. Imports (lines 13-20) — add `import { afterNavigate, invalidate } from '$app/navigation';` after the `svelte` import, and the constant import in the `$lib` group:
```ts
  import { log } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { ReadFailure } from '$contestant/components/readFailure';
  import { isValidResult } from '$lib/api/utils/isValidResult';
  import { getContestantContext } from '$lib/contexts/contestant/contestantContext.svelte';
```
Context read (line 28) — only stable members destructured; keep it that way:
```ts
  const { setDataRoot, userData } = getContestantContext();
```
**Effect to guard (lines 63-78)** — the apply-if-changed guard goes here; keep the `untrack` around `init` and the `setDataRoot(updater)` route (comment lines 61-62 explain why `dataRoot.update()` must not be called on the accessor):
```ts
  $effect(() => {
    if (validity.state !== 'resolved') return;
    const snapshot = {
      questionData: validity.questionData,
      userData: validity.userData,
      userId: validity.userId
    };
    setDataRoot((dr) => {
      dr.update(() => {
        dr.provideQuestionData(snapshot.questionData);
      });
    });
    untrack(() => userData.init(snapshot.userData, snapshot.userId));
  });
```
Guard shape: plain (non-`$state`) `let lastQuestionsKey: string | undefined` / `lastUserDataKey` holding `JSON.stringify(...)` snapshots; skip `setDataRoot` / `init` when equal.

**`afterNavigate` analog:** `routes/+layout.svelte:166-176`. Note its load-bearing comment: on the `enter` navigation SvelteKit 2.70.3 reports `to.route.id === null` and no `to.params` — so the `type === 'enter'` early return in RESEARCH's code example is required, not cosmetic.
```ts
  afterNavigate(() => {
    startPageview(page.route.id, page.params); // start the analytics view
    ...
  });
```
Use the callback-with-argument form from RESEARCH § Code Examples (`({ type, from, to }) => …`, `void invalidate(CONTESTANT_ENTITY_DEPENDENCY)`). Never `beforeNavigate`/`onNavigate` (Pitfall 2).

**Existing invalidation helper to mirror for error handling:** `lib/contestant/utils/rereadPageData.ts:16-21`:
```ts
export async function rereadPageData(logLabel: string): Promise<void> {
  await invalidateAll().catch((e) => {
    log.error(`${logLabel} Error reading the page data again: ${e?.message}`);
  });
  await tick();
}
```
→ `invalidate(KEY).catch((e) => log.error(...))` rather than a bare `void`.

### FIX-05 — `lib/contestant/utils/entityDependency.ts` (new utility constant)

**Analog:** `lib/contestant/utils/rereadPageData.ts` lines 1-5 (file docblock: what it is, where it runs, where it is tested) and lines 12-15 (TSDoc on the export). No existing `depends('app:…')` key exists anywhere in `apps/frontend/src` — this is the first. Shape:
```ts
/**
 * The dependency key of the Contestant App's entity-level load ... Runs on both sides.
 */
/** ... */
export const CONTESTANT_ENTITY_DEPENDENCY = 'app:contestant-entity';
```

### FIX-05 — `E/layout.tracking.test.ts` (unit, extend)

**Analog:** itself. The instrument (`routes/contestant/(protected)/loadTracking.testUtils.ts:74-99`) records every string property read on the event, and `extra` members are spread into it — so `depends` must be supplied through `EVENT_MEMBERS` (line 54) as a `vi.fn()`:
```ts
const EVENT_MEMBERS = { fetch: vi.fn(), locals: { supabase: { auth: { signOut: vi.fn() } } } };
```
The member-set assertion (lines 98-101) changes to include `depends`:
```ts
      expect(
        [...new Set(eventReads)].sort(),
        'the load takes fetch, locals, params and parent from the event and nothing else'
      ).toEqual(['fetch', 'locals', 'params', 'parent']);
```
→ `['depends', 'fetch', 'locals', 'params', 'parent']` plus `expect(EVENT_MEMBERS.depends).toHaveBeenCalledWith(CONTESTANT_ENTITY_DEPENDENCY)`. Keep the `trackedReads` (line 89) and `paramReads` (lines 90-97) assertions untouched. Header docblock lines 2-4 also say "nothing else" and must be updated.

### FIX-05 — `E/layout.svelte.test.ts` (component, extend)

**Analog for mocking `$app/navigation` and capturing callbacks:** `lib/dynamic-components/logoutButton/LogoutButton.svelte.test.ts:24-53`:
```ts
const { afterNavigateCallbacks, fakePage, goto, onNavigateCallbacks } = vi.hoisted(() => {
  ...
  return {
    afterNavigateCallbacks: [] as Array<() => void>,
    ...
  };
});

vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  goto,
  afterNavigate: (callback: () => void) => {
    afterNavigateCallbacks.push(callback);
  },
  ...
}));
```
Type the stored callback as `(nav: { type: string; from: …; to: … }) => void` and add `invalidate: vi.fn(async () => undefined)` in the same hoisted block. The existing file's hoisted spies and fake context (lines 13-38), `render(data)` helper (lines 92-103) and teardown (lines 78-89) are reused unchanged. For the guard test, mount once, then re-render with identical `data` — `render` mounts a fresh component, so the guard test needs a mount whose `data` prop is a `$state` object (pattern: `Layout.svelte.test.ts:18-23` declares `$state` at module scope in a `.svelte.test.ts` file) and asserts `setDataRoot`/`init` call counts after `flushSync()`. Existing assertion style (lines 134-137):
```ts
    expect(setDataRoot).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith(USER_DATA, USER.id);
```
Note the fallback stub `lib/testing/__mocks__/app-navigation.ts` exports both `afterNavigate` and `invalidate` as no-ops, so the current tests keep passing before the mock is added.

### FIX-05 — `tests/tests/specs/perm/perm-unnominated-entities.spec.ts` (E2E, new tests)

**Analog:** same file. A "stale browser" test (lines 134-144) and an in-app navigation test (lines 632-645) combine into the new `follow:`-style test:
```ts
    test('gate: an entry the browser still shows open is redirected to home, with focus on its heading', async ({
      contestantEntityPages
    }) => {
      await setNominationState(UNNOMINATED_CANDIDATE_EDITOR.grant, 'pending');
      await contestantEntityPages.openHome(UNNOMINATED_CANDIDATE_EDITOR.grant);
      await setNominationState(UNNOMINATED_CANDIDATE_EDITOR.grant, 'none');
      await contestantEntityPages.clickHomeProfileEntry();
      ...
```
```ts
      await navMenu.openMobileNav();
      await navMenu.expectNominationsItem();
      // No page is loaded from here on: the item is a navigation inside the application, ...
      await navMenu.openNominations();
      await contestantNominationsPage.expectShown(UNNOMINATED_CANDIDATE_EDITOR.grant);
```
Card assertion helper already used at line 947: `await contestantNominationsPage.expectCard(0, WRITTEN_PENDING_CARD);` (constant at lines 66-72). Rules from the file header (lines 8-16): every test begins with its state steps; titles carry a surface prefix (`gate:`/`holds:`/`nominations:`/`menu:`…) — a new prefix such as `follow:` must be added to the header's prefix list; no locator in the test body (all through fixtures of `fixtures/contestant/perm-unnominated-entities.ts`). Helpers: `setNominationState` (fixture line 233), `setAnswers` (304), `setOrganizationName` (337).

---

### FIX-06 — `lib/components/input/Input.svelte` (component, reactive transform)

**Analog:** itself, lines 246-255 (the bug):
```ts
  $effect(() => {
    if (type === 'select-multiple' && options) {
      // Compute into a local first so the effect never reads the `selectedOptions` state it also writes — ...
      const selected = ordered
        ? (value as Array<Id>).map((v) => options.find((o) => o.id === v)!) // We can be sure all ids are valid bc we checked it above
        : options.filter((o) => (value as Array<Id>).includes(o.id));
      selectedOptions = selected;
      unselectedOptions = options.filter((o) => !selected.includes(o));
    }
  });
```
The `Array.isArray(value) ? value : []` idiom already exists in this file's `ensureValue()` (line 267: `if (!Array.isArray(value)) value = [];`). Do not write `value` inside the effect (it is the parent's prop after reset); use a local `ids`. Drop the false "checked it above" comment and the `!` non-null assertion in favour of a type-guard filter.

### FIX-06 — `lib/components/input/Input.selectMultiple.svelte.test.ts` (new component test)

**Analog:** `lib/components/input/Input.focusReturn.svelte.test.ts` — header docblock style, hoisted i18n, component-context mock, dynamic import, and the `OPTIONS` fixture:
```ts
const { i18n } = vi.hoisted(() => ({
  i18n: { locale: 'en', locales: ['en', 'fi'] as ReadonlyArray<string> }
}));

vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({
    get locale() { return i18n.locale; },
    get locales() { return i18n.locales; },
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

const OPTIONS = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' }
];
```
Mount/teardown pattern: `Input.svelte.test.ts:58-78` (`target` + `teardown` array, `mount(...)`, `flushSync()`, `unmount` in teardown). Here the subject is the harness, not `Input` directly.

### FIX-06 — harness `.svelte` (new test harness)

**Analog:** `lib/contexts/filter/__tests__/FilterContextHarness.svelte` (lines 1-30): an HTML comment header stating "Test-only harness…", typed `Props`, `$props()`. The spread it must reproduce is `QuestionInput.svelte:134-137`:
```svelte
  const allProps = $derived({ ...inputProps, ...restProps, onChange: handleChange } as InputProps);
</script>

<Input {...allProps} />
```
Harness: a `$state` field (e.g. `label` or `info`) exposed through a prop callback or exported setter, a `$derived` props object `{ type: 'select-multiple', ordered, options, label }` with no `value`, and `<Input {...props} />`. Keep it inside `apps/frontend/src` so `$lib` aliases resolve.

### FIX-06 — `contestant-journey.spec.ts` steps 12-13 (pageerror collector)

**Analog:** `tests/tests/fixtures/shared/forensicCapture.fixture.ts:47-49` (the only `page.on('pageerror')` in `tests/`):
```ts
  page.on('pageerror', (err: Error) => {
    log.consoleLines.push(`[${new Date().toISOString()}] pageerror: ${err.message}`);
  });
```
Register before step 12 (`contestant-journey.spec.ts:600`), assert after step 13's `contestantProfilePage.submit()` (line 682) that no collected message matches `/reading 'map'/`. Spec has `playwright/no-conditional-in-test` lint — keep the assertion a single `expect(errors.filter(...)).toEqual([])`. Fallback to `page.on('console')` (same fixture, line 43) if not red first (Pitfall 9).

---

### FIX-07 — `lib/components/input/parts/MultipleTextPart.svelte` (component, CSS)

**Analog:** itself, rows template lines 192-253. The two lines to change:
```svelte
<div class="flex flex-col gap-4">            <!-- line 192: add `@container` here -->
  ...
          <div class="flex items-center gap-2">   <!-- line 197: becomes flex-wrap row -->
            {#if multilingual}
              <label
                id="{id}-label-{index}-{locale}"
                lang={locale}
                class="{inputLabelClass} transition-opacity"
                class:opacity-0={!isTranslationsVisible}>{t(assertTranslationKey(`lang.${locale}`))}</label>
            {/if}
            <input ... class={rowInputClass} ... aria-labelledby={multilingual ? `${id}-label ${id}-label-${index}-${locale}` : `${id}-label`} />
            {#if localeIndex === 0}
              <div class="flex flex-shrink-0 items-center gap-2">   <!-- line 221: button group, add ms-auto -->
```
`inputLabelClass` (`lib/components/input/shared.ts:17`) = `'label-sm label pointer-events-none min-w-[4rem] mx-md my-2 px-0 text-secondary'` — the `min-w-[4rem] mx-md` is the reserved width the operator called a "left margin". `rowInputClass` is defined at lines 185-186 (contains `grow`; add `min-w-0`/`basis-full @min-[22rem]:basis-0`). Keep the label in the DOM (`aria-labelledby` at line 212 references it; Pitfall 5): switch `class:opacity-0` to `class:sr-only`. `sr-only` precedent in sibling part: `parts/ImagePart.svelte:86`.

Sibling with the same hidden-label pattern, NOT in scope but note for consistency: `parts/MultilingualTextPart.svelte:110, 138-139` (`class:opacity-0={!showLanguageLabels}`). Do not change it in this phase unless the planner widens FIX-07.

**No analog** for `@container` / `@min-[…]:` — no file in `apps/frontend/src` uses Tailwind container queries. Use RESEARCH § FIX-07 step 2.

### FIX-07 — `contestant-entry-phone.spec.ts` (E2E, signed-in describe)

**Analog:** itself, lines 115-116 and 212-222:
```ts
for (const viewport of PHONE_VIEWPORTS) {
  const width = viewport.width;
  ...
  test.describe(`signed in, ${width}px wide`, () => {
    test.use({ ...phoneUse(viewport), storageState: STORAGE_STATE });

    test(`phone ${width}: the password-reset page does not overflow`, async ({ page }) => {
      const passwordResetPage = createContestantPasswordResetPage(page);
      await passwordResetPage.openDirectly();
      await passwordResetPage.expectShown();
      await passwordResetPage.expectAddress(TEST_CANDIDATE_EMAIL);
      await createPageGeometry(page).expectNoHorizontalOverflow();
    });
  });
```
New tests: `createContestantProfilePage(page)` → `open()` (fixture surface line 19) → `expectFitsViewport()` (fixture line 354, delegates to `geometry.expectNoHorizontalOverflow()`), once hidden and once after opening the `[qu-info-multipleText]` question's translations. Title pattern: `phone ${width}: …does not overflow`. The spec header (lines 1-24) lists what the file covers; extend it.

### FIX-07 — `contestantProfilePage.fixture.ts` (optional step)

**Analog:** `tests/tests/fixtures/shared/multilingualTextFieldFixture.fixture.ts:69-74`:
```ts
    async openTranslations(scope: Locator): Promise<void> {
      await scope.getByTestId(testIds.shared.multilingualToggle).click();
      const textboxes = scope.getByRole('textbox');
      await expect(textboxes.nth(1)).toBeVisible();
    },
```
The profile fixture already holds `multilingual = createMultilingualTextField(page)` (line 116) and `questionLocator(label)` (lines 112-114); a step `openQuestionTranslations(label)` = `multilingual.openTranslations(questionLocator(label).first())`, listed in the Surface docblock (lines 6-40). `expandNameTranslations()` (surface line 26) is the in-file precedent.

---

### FIX-08 — `lib/layouts/main/Layout.svelte` (layout, event-driven)

**Analog (window Escape listener):** `lib/components/term/Term.svelte:88-95`:
```svelte
<svelte:window
  onresize={() => { if (visible) calculatePosition(); }}
  onkeydown={(e) => {
    // WCAG 2.1 AA SC 1.4.13: ... Escape hides the popup in place.
    if (e.key === 'Escape' && visible) dismissed = true;
  }} />
```
**Analog (guard semantics):** `lib/components/modal/ModalContainer.svelte:99-110`:
```ts
  function handleEscape(e: KeyboardEvent) {
    if (e.defaultPrevented || !isTopmostDialog(modalContainer)) return;
    if (isOpen && !holdOpen && e.key == 'Escape') {
      handleClose();
      e.stopPropagation();
      e.preventDefault();
    }
  }
```
Note: ModalContainer also calls `stopPropagation()` on `document`, so a window listener never sees a modal's Escape at all; only a `holdOpen` modal lets it through — hence the `hasOpenDialog()` guard. A visible `Term` popup also listens on window and does not `preventDefault`: one Escape will dismiss the popup and close the drawer together; planner may add `e.preventDefault()` in Term or accept it.

Reuse existing `closeDrawer()` (lines 59-62) — it already returns focus:
```ts
  function closeDrawer() {
    isDrawerOpen = false;
    drawerOpenElement?.focus();
  }
```
Place `<svelte:window onkeydown={handleKeydown} />` before the skip link (line 65). No `view-transition-name` (CLAUDE.md results-navigation invariants). Update the component docblock (lines 1-16) to mention Escape.

### FIX-08 — `lib/components/modal/openDialogs.ts` (add `hasOpenDialog`)

**Analog:** itself lines 29-36:
```ts
/**
 * Whether a dialog is the topmost open modal, the one an Escape belongs to.
 * @param dialog - The dialog to test.
 * @returns `true` when the dialog was the last recorded and is still recorded.
 */
export function isTopmostDialog(dialog: HTMLDialogElement | undefined): boolean {
  return !!dialog && stack[stack.length - 1] === dialog;
}
```
Add `hasOpenDialog(): boolean` with the same TSDoc shape; update the file docblock (lines 1-7), which says only "each modal component" reads the stack.

### FIX-08 — `lib/layouts/main/Layout.svelte.test.ts` (component, extend)

**Analog:** itself, lines 123-154:
```ts
function openFromMenuButton(): HTMLButtonElement {
  const menuButton = target.querySelector<HTMLButtonElement>('[data-testid="nav-menu-toggle"]')!;
  menuButton.focus();
  menuButton.click();
  flushSync();
  vi.advanceTimersByTime(100);
  expect(document.activeElement?.id).toBe('drawerCloseButton');
  return menuButton;
}

  it('returns focus to the menu button when the drawer is closed by clicking the overlay', () => {
    const menuButton = openFromMenuButton();
    target.querySelector<HTMLElement>('.drawer-overlay')!.click();
    flushSync();
    expect(document.activeElement).toBe(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
  });
```
New cases: dispatch `new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })` on `document.activeElement`; negative: already-`defaultPrevented` event (dispatch with `cancelable: true` and a capturing `document` listener calling `preventDefault()`), drawer closed, and an open dialog (`pushOpenDialog(document.createElement('dialog'))` from `$lib/components/modal/openDialogs`, removed in `afterEach`). Header docblock (lines 1-9) lists the covered close paths; add Escape. Its line 4 carries historical narrative ("…has always called…", "found it (Phase 169)") — when editing the header, rewrite to present-tense per comment hygiene.

### FIX-08 — `tests/tests/fixtures/shared/navMenu.fixture.ts`

**Analog:** itself. Interface (lines 68-69) and implementation (lines 154-158):
```ts
  /** Close the open nav drawer through its close item, the menu's first item. */
  closeNav(): Promise<void>;
  ...
    async closeNav(): Promise<void> {
      // The drawer's close item is the first `nav-menu-item` of every menu. The Escape key does not close the drawer.
      await this.items().first().click();
      await expect(menu).toBeHidden();
    },
```
Add `closeNavByEscape()` to the interface, the implementation (`page.keyboard.press('Escape')`, `expect(menu).toBeHidden()`, `expect(toggle).toBeFocused()` — `toggle` is defined at line 118), and the Surface list in the file docblock (line 16 lists `closeNav()`). Remove the false sentence from `closeNav`'s comment.

### FIX-08 — `contestant-journey.spec.ts` lines 401 and 938

Both are bare `await page.keyboard.press('Escape');` after `navMenu.openMobileNav()` (step 2.5 at line 394-402; the menu step ending line 938). Replace with `await navMenu.closeNavByEscape();`. Re-run `perm-1e1cg1co` and `perm-disable-election-1co` (Pitfall 7).

---

### FIX-09 — `lib/components/infoAnswer/InfoAnswer.svelte` (component, transform)

**Analog:** itself, lines 37-49 (the bug — the parameter is overwritten with the whole answer):
```ts
  function formatLinkListItem(link: string | undefined): string {
    link = checkUrl(question.formatAnswer({ answer }));
    if (!link) return '';
    const text = getLinkText(link);
    ...
```
Fix: `function formatLinkListItem(item: string): string { const link = checkUrl(item); … }`. Caller (lines 78-85) unchanged:
```svelte
    {@html sanitizeHtml(
      question.formatAnswer({ answer, separator: ' ', map: formatLinkListItem })
    )}
```
The neighbouring `formatTagItem(item: string)` (lines 54-56) is the correct signature to copy.

### FIX-09 — `lib/components/infoAnswer/InfoAnswer.svelte.test.ts` (new component test)

**Analog (component test with a real `@openvaa/data` object):** `lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts:1-11, 51-57`:
```ts
import { DataRoot } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
...
vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: { current: false } })
}));

const { default: EntityDetails } = await import('./EntityDetails.svelte');
```
**Question construction:** `lib/contestant/tasks/unanswered.test.ts:152-161`:
```ts
    const root = new DataRoot();
    const multipleTextQuestion = new MultipleTextQuestion({
      root,
      data: { id: 'multipleText', type: 'multipleText', name: 'Multiple text', categoryId: 'category' }
    });
```
→ add `subtype: 'linkList'`. InfoAnswer only calls `getComponentContext().t`, so the component mock is the only mock needed. File header docblock states what the file holds (house style in every `.svelte.test.ts` above).

---

### FIX-10 — `lib/i18n/wrapper.ts` (utility, transform)

**Analog:** itself, lines 19-37:
```ts
export function t(key: TranslationKey, params?: Record<string, unknown>): string {
  const override = getOverride(key, params);
  if (override !== undefined) return override;

  const messageFn = (m as unknown as MessageModule)[key];
  if (typeof messageFn === 'function') {
    try {
      return messageFn(params);
    } catch (e) {
      log.error('Paraglide message function threw; falling back to the message key', { err: e });
      return key;
    }
  }
  return key;
}
```
Change only `messageFn(params)` → `messageFn(withEmptyDefaults(params))`. If `withEmptyDefaults` goes in a new module (e.g. `lib/i18n/emptyDefaults.ts`), give it TSDoc and import it like `./overrides` (line 3, no `.js` extension). Code shape in RESEARCH § Code Examples.

### FIX-10 — `lib/i18n/overrides.ts` (utility, transform)

**Analog:** itself, lines 25-38:
```ts
export function getOverride(key: string, params?: Record<string, unknown>): string | undefined {
  const locale = getLocale();
  const overrides = overrideMap[locale];
  if (!overrides || !(key in overrides)) return undefined;

  const template = overrides[key];
  if (!params || Object.keys(params).length === 0) return template;

  try {
    return new IntlMessageFormat(template, locale).format(params) as string;
  } catch {
    return template;
  }
}
```
Becomes: parse once, collect argument names from `getAst()` (recurse plural/select `options[*].value`), return `template` when there are none, fill missing with `''`, `catch` → `log.debug(...)` + `return undefined`. Import `log` from `@openvaa/app-shared` as `wrapper.ts:1` does. Update the TSDoc (lines 21-24) to state the new fallback.

### FIX-10 — `lib/i18n/tests/overrides.test.ts` (rewrite one case) and `wrapper.test.ts` (new)

**Analog:** `overrides.test.ts` (whole file; `beforeEach(clearOverrides)`, `test(...)` style, `getLocale()` returns `'en'` from the stub). The case to rewrite deliberately (lines 32-38):
```ts
  test('getOverride returns raw template on ICU parse error', () => {
    setOverrides('en', { bad: { key: '{broken, plural, }' } });
    // The catch arm at `overrides.ts:36` returns the template *unchanged*, ...
    const result = getOverride('bad.key', { broken: 1 });
    expect(result).toBe('{broken, plural, }');
  });
```
→ retitle to "...returns undefined on ICU parse error, so t() falls back", `expect(result).toBeUndefined()`, and drop the comment (it cites a line number and argues for the old value).

**`vi.mock` of `$lib/paraglide/messages` with named keys:** no existing test does this (vitest.config.ts line 23 aliases the module to a default-export Proxy stub that a namespace import cannot enumerate). Closest hoisted-mock analog: `lib/contestant/utils/rereadPageData.test.ts:8-13`:
```ts
const { invalidateAll, readAnswersLocked } = vi.hoisted(() => ({
  invalidateAll: vi.fn(),
  readAnswersLocked: vi.fn()
}));
vi.mock('$app/navigation', () => ({ invalidateAll }));
```
→ `vi.mock('$lib/paraglide/messages', () => ({ 'test.greeting': (i?: Record<string, unknown>) => \`Hello ${i?.name}!\` }))`, then `const { t } = await import('../wrapper');`.

Optional catalogue guard: `lib/i18n/tests/compiledMessages.test.ts:1-35` — imports the compiled index by file path and skips when absent (`compiled` is `undefined` when `_index.js` does not exist; `COMPILE_COMMAND` names the remedy).

## Shared Patterns

### Component-test scaffolding (all `.svelte.test.ts`)
**Source:** `E/layout.svelte.test.ts:7-103`, `lib/layouts/main/Layout.svelte.test.ts:11-121`
**Apply to:** FIX-05, FIX-06, FIX-08, FIX-09 tests
- File header docblock stating what the file holds (present tense, no phase refs).
- `vi.hoisted` for spies, `vi.mock('$lib/contexts/component', …)` with `t: (key) => key`, then `const X = (await import('./X.svelte')).default;` AFTER the mocks.
- `mount` into a fresh `div` appended to `document.body`, `flushSync()`, teardown array with `unmount` + `target.remove()`; `afterEach` `vi.restoreAllMocks(); vi.resetAllMocks();`.
- `window.matchMedia` stub when anything imports `svelte/motion` (`E/layout.svelte.test.ts:50-65`).

### Context destructuring
**Source:** `E/+layout.svelte:28`
**Apply to:** FIX-05 layout edits
Destructure only stable members (`setDataRoot`, `userData`); read `contestantCtx.nominations` / `taskState` / `dataRoot` through the context object.

### E2E rigidity contract
**Source:** header of `perm-unnominated-entities.spec.ts:16`, `navMenu.fixture.ts:36-37`, `forensicCapture.fixture.ts:21`
**Apply to:** every spec/fixture change
No `expect.soft`, no try/catch around assertions, no conditionals in a test body, every locator behind a fixture step anchored on `testIds`; new fixture steps go into the file's Surface docblock list.

### Comment hygiene on rewritten docblocks
**Apply to:** `E/+layout.server.ts:13`, `E/(nominated)/+layout.server.ts:11`, `layout.tracking.test.ts:2-4`, `navMenu.fixture.ts:155`, `overrides.test.ts:34-35`, `Layout.svelte.test.ts:4`
Describe the code as it now is; no "previously", no `.planning/` paths, no plan numbers.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `MultipleTextPart.svelte` container-query layout | component (CSS) | — | No `@container` / `@min-[…]:` usage anywhere in `apps/frontend/src`; use RESEARCH § FIX-07 (Tailwind 4.3.3 built-ins, stock `--container-*` sizes) |
| `wrapper.test.ts` named-key Paraglide mock | test | transform | Partial: hoisted `vi.mock` pattern exists, but no test mocks `$lib/paraglide/messages` with named exports; RESEARCH § FIX-10 gives the shape |
| `depends()` dependency key | server load | — | Partial: first `depends('app:…')` in the app; SvelteKit API per RESEARCH |

## Metadata

**Analog search scope:** `apps/frontend/src/{routes/contestant,lib/components,lib/layouts,lib/contestant,lib/i18n,lib/dynamic-components,lib/contexts,lib/testing}`, `tests/tests/{specs/contestant,specs/perm,fixtures/shared,fixtures/contestant}`
**Files scanned:** ~45
**Pattern extraction date:** 2026-11-28
