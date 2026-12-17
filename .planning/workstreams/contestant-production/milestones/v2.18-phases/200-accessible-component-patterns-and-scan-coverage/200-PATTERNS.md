# Phase 200: Accessible Component Patterns and Scan Coverage - Pattern Map

**Mapped:** 2026-11-28
**Files analyzed:** 27 (new or modified)
**Analogs found:** 26 / 27. The one without an analog is `tabPanel.ts`, and the closest file is `tabs/tabKey.ts`.

Line numbers are as read on 2026-11-28. Check them again if Phase 199 lands first, because it changes `input/` and focus handling.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `apps/frontend/src/lib/components/tabs/Tabs.svelte` (rewrite) | component | event-driven (keyboard, click) | itself (current markup) + `Expander.svelte` local-state pattern | exact (self) |
| `apps/frontend/src/lib/components/tabs/Tabs.type.ts` (modify) | type | — | itself; `Expander.type.ts` | exact |
| `apps/frontend/src/lib/components/tabs/tabPanel.ts` (NEW) | utility | transform | `apps/frontend/src/lib/components/tabs/tabKey.ts` | partial |
| `apps/frontend/src/lib/components/tabs/index.ts` (modify) | barrel | — | itself | exact |
| `apps/frontend/src/lib/components/tabs/Tabs.svelte.test.ts` (extend) | test (jsdom) | event-driven | itself | exact |
| `apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte` (modify) | component (consumer) | local state | itself, lines 154-178 | exact |
| `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte` (modify) | route layout (consumer) | navigation-driven | itself, lines 76-106 | exact |
| `apps/frontend/src/lib/utils/focusNavigationTarget.ts` (modify) | utility | event-driven (afterNavigate) | itself, lines 49-60 | exact |
| `apps/frontend/src/lib/utils/focusNavigationTarget.test.ts` (extend) | test (jsdom) | — | itself | exact |
| `apps/frontend/src/lib/components/expander/Expander.svelte` (rewrite) | component | local state (toggle) | itself (current state, callbacks) | exact (self) |
| `apps/frontend/src/lib/components/expander/Expander.type.ts` (modify) | type | — | itself | exact |
| `apps/frontend/src/lib/components/expander/Expander.svelte.test.ts` (NEW) | test (jsdom) | event-driven | `apps/frontend/src/lib/components/input/Radio.svelte.test.ts` + `tabs/Tabs.svelte.test.ts` | role-match |
| `apps/frontend/src/app.css` (modify: token, optionally the dark block) | config (theme CSS) | — | `app.css` `:where(.checkbox)` rule, lines 461-467 | exact |
| `apps/frontend/src/lib/components/input/shared.ts` (modify) | config (class constants) | — | itself, lines 11-30 | exact |
| `apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte` (modify a class string only) | component | — | itself, line 186 | exact |
| `apps/frontend/src/lib/components/select/Select.svelte` (modify a class string only) | component | — | itself, line 264 | exact |
| `tests/tests/utils/nonTextContrast.ts` (add a boundary helper) | test utility | browser evaluate | itself, `measureBorderContrast`, lines 42-88 | exact |
| `tests/tests/utils/nonTextContrast.test.ts` (add a case) | unit test | — | itself | exact |
| `tests/tests/specs/contestant/contestant-entry-scan.spec.ts` (add contrast tests) | E2E spec | request-response | `contestant-a11y.spec.ts` terms-checkbox contrast test, lines 476-493 | exact |
| `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts` (optional getter / expect step) | fixture | — | itself, `expectTypedTextAtTheBodySize`, lines 555-560 | exact |
| `tests/tests/specs/a11y/contestant-a11y.spec.ts` (expandEveryCategory, unsaved-logout scans, profile edge, docblock) | E2E spec | — | itself + `perm-unnominated-entities.spec.ts` `nominated-home-logout-dialog` | exact |
| `tests/tests/specs/perm/perm-unnominated-entities.spec.ts` (new `nominated-questions-empty` entry) | E2E spec | — | itself, `nominated-home`, lines 853-878 | exact |
| `tests/tests/specs/a11y/a11y-smoke.spec.ts` (Tabs keyboard tests; comment at line 153) | E2E spec | keyboard | itself, `navigation-a11y — focus lands on heading…`, lines 305-334 | exact |
| `tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts` (lines 58-66, 135-147) | fixture | — | itself | exact |
| `tests/tests/fixtures/voter/entityFilters.fixture.ts` (lines 177-192) | fixture | — | itself | exact |
| `tests/tests/fixtures/contestant/contestantTermsOfUsePage.fixture.ts` (lines 201-210) | fixture | — | itself | exact |
| `tests/tests/fixtures/voter/questionInfo.fixture.ts` (line 105-108) and `tests/tests/specs/voter/voter-journey.spec.ts` (comment at line 665) | fixture / spec | — | themselves | exact |

## Pattern Assignments

### `apps/frontend/src/lib/components/tabs/Tabs.svelte` (component, event-driven)

**Analog:** the current file. Keep its script and replace its markup and key handling.

**Docstring to update** (lines 1-25). The `### Accessibility` section (lines 15-18) has a `TODO[a11y]` for arrow keys. Replace it with the APG description, and change "Any valid attributes of a `<ul>` element" (line 9) to `<div>`:
```svelte
### Accessibility

- The tab can be activated by pressing `Enter` or `Space`.
- TODO[a11y]: Add support for keyboard navigation with the arrow keys.
```

**Script to keep as is** (lines 27-57): the imports, `$props()` destructuring with `$bindable`, the `activeKey` derivation and `activate()` with its `shouldAnimate` gate. The View Transition invariant requires that gate to stay.
```svelte
<script lang="ts" generics="TTab extends Tab = Tab">
  import { concatClass } from '$lib/utils/components';
  import { shouldAnimate, startViewTransition } from '$lib/utils/viewTransition';
  import { tabKey } from './tabKey';
  import type { Tab, TabsProps } from './Tabs.type';

  let {
    tabs = [],
    activeTab = $bindable(),
    onChange,
    transitionOnChange = false,
    ...restProps
  }: TabsProps<TTab> = $props();

  const activeKey = $derived(
    tabs.some((tab) => tabKey(tab) === activeTab) ? activeTab : tabs[0] ? tabKey(tabs[0]) : undefined
  );

  function activate(tab: TTab): void {
    const key = tabKey(tab);
    // A local tab switch has no navigation target, so `shouldAnimate` gets no URL: its SSR, feature-detect and reduced-motion gates still apply.
    if (transitionOnChange && shouldAnimate(undefined)) {
      startViewTransition(() => {
        activeTab = key;
      });
    } else {
      activeTab = key;
    }
    onChange?.(tab);
  }
</script>
```

**Markup to replace** (lines 59-89). Move the classes and the `data-testid="tab-{index}"` onto `<button type="button" role="tab">`. Remove `tabindex="0"`, `onkeyup` and the Enter/Space `onkeydown`. Keep the `concatClass(restProps, …)` forwarding on the tablist:
```svelte
<ul role="tablist" {...concatClass(restProps, 'flex items-center justify-start bg-base-300 px-0 py-8 overflow-auto')}>
  {#each tabs as tab, index}
    {@const active = tabKey(tab) === activeKey}
    <li
      class="btn btn-outline text-md hover:bg-base-100 hover:text-primary focus:bg-base-100 focus:text-primary m-0 h-[2.2rem] min-h-[2.2rem] w-auto flex-grow
       truncate rounded-sm px-12 font-bold"
      class:text-primary={!active}
      class:bg-base-100={active}
      tabindex="0"
      role="tab"
      data-testid="tab-{index}"
      onclick={() => activate(tab)}
      ...
      <span class="uc-first">{tab.label}</span>
    </li>
  {/each}
</ul>
```
- Delete the `<!-- reason: role="tablist" … aria-required-parent -->` comment (lines 59-61), or rewrite it, because the `<li>` it explains is gone.
- An id base is needed for `id="{baseId}-tab-{index}"` and `aria-controls="{baseId}-panel"`. Use an `id?: string` prop, falling back to Svelte 5's `$props.id()`. Check the installed Svelte version supports `$props.id()` before relying on it.
- RESEARCH Pattern 1 has the keydown shape: ArrowLeft/Right wrap, Home/End, `preventDefault`, focus, then `activate`.

---

### `apps/frontend/src/lib/components/tabs/Tabs.type.ts` (type)

**Analog:** the current file (all 27 lines). Every prop carries TSDoc, with `@default` given inline:
```ts
import type { SvelteHTMLElements } from 'svelte/elements';

export type TabsProps<TTab extends Tab = Tab> = SvelteHTMLElements['ul'] & {
  /**
   * The tabs to show, in order.
   */
  tabs: Array<TTab>;
  /**
   * The key of the active tab, matched against each tab's `id ?? label` (see `tabKey`). ... @default the first tab
   */
  activeTab?: string;
```
Change `SvelteHTMLElements['ul']` to `['div']`. Add `id?: string` with TSDoc saying it is the base of the tab and panel ids. Keep `Tab` (lines 22-27) unchanged.

---

### `apps/frontend/src/lib/components/tabs/tabPanel.ts` (NEW utility, transform)

**Closest analog:** `apps/frontend/src/lib/components/tabs/tabKey.ts`, a tiny pure helper re-exported through `export * from './tabKey'` in `index.ts`. Use RESEARCH Pattern 1's `tabPanelAttributes(id, tabs, activeKey)`. Give the export TSDoc, call `tabKey` for the key match, and return an `as const` object.

**Barrel** (`tabs/index.ts`, current content):
```ts
export * from './tabKey';
export { default as Tabs } from './Tabs.svelte';
export * from './Tabs.type';
```
Add `export * from './tabPanel';`, keeping the alphabetical order.

---

### `apps/frontend/src/lib/components/tabs/Tabs.svelte.test.ts` (test, extend)

**Analog:** the current file (83 lines).

**Mount harness** (lines 5-33). Reuse it as is. It returns the `[role="tab"]` elements:
```ts
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
...
function render(props: { activeTab?: string; onChange?: (tab: TestTab) => void }): Array<HTMLElement> {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(Tabs<TestTab>, { target, props: { tabs: TABS, ...props } });
  flushSync();
  return Array.from(target.querySelectorAll<HTMLElement>('[role="tab"]'));
}
```
**Active-tab reader to switch** (lines 35-37). It reads a class, and RESEARCH says to read `aria-selected` instead:
```ts
function activeLabels(tabs: Array<HTMLElement>): Array<string> {
  return tabs.filter((tab) => tab.classList.contains('bg-base-100')).map((tab) => tab.textContent!.trim());
}
```
**Test to replace** (lines 75-82). It dispatches `keyup` Enter, which a native button no longer handles. jsdom does not synthesise a click from a key on a button, so replace this case with the ArrowRight/Home/End/wrap cases in RESEARCH § Code Examples, and assert `tabIndex` (`[-1, 0, -1]`) and `aria-selected`. Add one more assertion: `aria-controls` equals the panel id, and the tab ids follow `${id}-tab-${index}`.

---

### `apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte` (consumer, local state)

**Analog:** the current lines 154-178. Wrap the `{#if activeContent …}` chain in one stable panel `<div {...tabPanelAttributes(…)}>`, and only when `contentTabs.length > 1`. A conditional *attribute* object is acceptable here. Keep the inner testids and the `bind:` / `transitionOnChange` comments:
```svelte
  {#if contentTabs.length > 1}
    <!-- bind: keep — Tabs.activeTab is $bindable -->
    <!-- transitionOnChange: ... -->
    <Tabs
      tabs={contentTabs}
      bind:activeTab
      onChange={handleContentTabChange}
      transitionOnChange
      class="px-10"
      style="view-transition-name: entity-detail-tabs" />
  {/if}
  {#if activeContent === 'info'}
    <div data-testid="voter-entity-detail-info"><EntityInfo {entity} questions={infoQuestions} /></div>
  {:else if activeContent === 'opinions'}
    <div data-testid="voter-entity-detail-opinions">
```
- Pass the same `id` to `Tabs` and to `tabPanelAttributes`. A drawer and the Contestant preview can each mount one, so derive the id per instance (`$props.id()`), not from a constant.
- Context rule: this file reads contexts. Do not destructure reactive accessors and do not alias `dataRoot` in anything you add.
- `EntityDetails.svelte.test.ts` queries `[role="tab"]`, which stays valid.

---

### `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte` (consumer, navigation-driven)

**Analog:** the current lines 76-106:
```svelte
  function handleEntityTabChange(tab: EntityTab): void {
    const plural = pluralForEntityType(tab.id);
    if (!plural) return;
    goto(buildListRoute(activeElectionId, plural, page), { noScroll: true });
    track('results_changeTab', { entityType: tab.id });
  }
</script>

<div class="pb-safelgb pl-safemdl pr-safemdr match-w-xl:px-0 w-full max-w-xl">
  {#if entityTabs.length > 1}
    <Tabs
      tabs={entityTabs}
      activeTab={activeEntityType}
      onChange={handleEntityTabChange}
      style="view-transition-name: results-entity-tabs"
      data-testid="voter-results-entity-tabs" />
  {/if}

  {#if activeEntityType || drawerVisible}
    {@render children()}
  {:else}
```
- Put the panel attributes on an **always-present** wrapper `<div>` around the `{#if activeEntityType || drawerVisible}` chooser, and make every attribute conditional (`role={entityTabs.length > 1 ? 'tabpanel' : undefined}` and so on). A wrapper element added only under a condition would remount the subtree, and `voter-results-redraw` asserts that the container node survives.
- Invariant: add no tracked `url` read here or in the `(located)` load. `layout.tracking.test.ts` guards the load.
- Reactive reads stay `voterCtx.X` (see the comment at lines 66-67).

---

### `apps/frontend/src/lib/utils/focusNavigationTarget.ts` (utility, event-driven)

**Analog:** the current lines 49-60. The carve-out goes into `focusIfPresent` (or before the first lookup in `schedule`):
```ts
  function findTarget(): HTMLElement | null {
    return doc.querySelector<HTMLElement>(FOCUS_ON_NAV_SELECTOR) ?? doc.querySelector<HTMLElement>('h1');
  }

  function focusIfPresent(): boolean {
    const target = findTarget();
    if (!target) return false;
    cancel();
    // `preventScroll` keeps the scroll position that `goto({ noScroll })` navigations ask for.
    target.focus({ preventScroll: true });
    return true;
  }
```
- Add `if (doc.activeElement?.closest('[role="tablist"]')) { cancel(); return true; }`. Returning true also stops the MutationObserver wait from starting.
- Extend the module docblock (lines 1-9) by one sentence. It already says "It never takes focus from the user". Add that focus on a tab in a tablist is left where it is, and keep the comment free of history.

---

### `apps/frontend/src/lib/utils/focusNavigationTarget.test.ts` (test, extend)

**Analog:** the current file. Helpers: `manualFrame()` (lines 11-23), `appendHeading()` (lines 38-44). The closest existing case is "does not take focus back when focus moved while the target was still pending" (lines 87-97):
```ts
  it('does not take focus back when focus moved while the target was still pending', async () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    const frame = manualFrame();
    focusNavigationTarget({ schedule: frame.schedule });
    frame.runFrame();
    button.focus();
    appendHeading({ 'data-focus-on-nav': '' });
    await flushMutations();
    expect(document.activeElement).toBe(button);
  });
```
New case: append `<div role="tablist"><button role="tab"></button></div>` and an `<h1 tabindex="-1">`, focus the tab, call `focusNavigationTarget` and `runFrame()`, and expect the tab to keep focus. Add a control case: a button focused **outside** a tablist before the frame still loses focus to the h1. No existing case focuses a control before the first frame (lines 67-75 start from `document.body`), so the control has to be new. The new case must be seen failing against the current code before the carve-out lands.

---

### `apps/frontend/src/lib/components/expander/Expander.svelte` (component, local-state toggle)

**Analog:** the current file (167 lines).

**State and callbacks to keep** (lines 74-85), including the accepted-warning comment:
```svelte
  // `defaultExpanded` is a render-time-only prop; consumers do not toggle it after mount. Seed once, then own state locally.
  // svelte-ignore state_referenced_locally
  let expanded = $state(defaultExpanded);

  function toggleExpanded() {
    expanded = !expanded;
    if (expanded) {
      onExpand?.();
    } else {
      onCollapse?.();
    }
  }
```
**Remove:** `getComponentContext` / `t` (lines 46, 64-68). `common.expandOrCollapse` stays in the catalog because `QuestionOpenAnswer.svelte:68` uses it. Also remove `collapse`, `collapse-title` and `collapse-content` from `collapseClasses` / `titleClasses` / `contentClasses` (lines 92, 98, 123), keeping the variant switch structure (lines 97-139). The `!px-0` overrides existed only to beat DaisyUI's `.collapse-title` padding. Without it, re-express them as plain utilities.

**Markup to restructure** (lines 144-167):
```svelte
<div {...concatClass(restProps, collapseClasses)}>
  <input
    type="checkbox"
    class="min-h-0"
    aria-label={t('common.expandOrCollapse')}
    onclick={toggleExpanded}
    checked={expanded} />
  <div class={titleClasses}>
    {title}
    <div
      class={cn(
        'ml-md transition-transform duration-200 ease-linear',
        expanded ? 'rotate-270' : 'rotate-90',
        iconClass
      )}>
      <Icon name="next" size="sm" color={iconColor} />
    </div>
  </div>
  {#if expanded}
    <div class={contentClasses}>
      {@render children?.()}
    </div>
  {/if}
</div>
```
- The outer `<div {...concatClass(restProps, …)}>` stays. It carries the consumers' `data-testid`.
- `<input>` + title `<div>` become one `<button type="button" aria-expanded={expanded} aria-controls={expanded ? contentId : undefined} onclick={toggleExpanded} class={titleClasses}>`. The `<button>` holds the title (string, or `{@render title()}` when it is a snippet) and the icon wrapper. Change the icon wrapper to a `<span>`, because a `<div>` is invalid inside a button.
- Keep the `{#if expanded}` gating. Put `id={contentId}` on the content div.
- Update the docstring (lines 14, 21): the title names the button and no longer an `aria-label`. Document `edgeToEdge` and the snippet title if they are added.

---

### `apps/frontend/src/lib/components/expander/Expander.type.ts` (type)

**Analog:** the current file. Every prop has TSDoc, and `title` is required:
```ts
export type ExpanderProps = SvelteHTMLElements['div'] & {
  /**
   * The content of the expander.
   */
  children?: Snippet;
  /**
   * Title is seen as the text in the expander's visible part, and it is mandatory.
   * Title will also be used as a 'aria-label' for a checkbow on which the expander operates on.
   */
  title: string;
```
Rewrite the `title` TSDoc and widen it to `string | Snippet` if the discretionary snippet is taken. `SvelteHTMLElements['div']` already declares `title?: string`, so intersecting it with `Snippet` needs `Omit<SvelteHTMLElements['div'], 'title'>`. Add `edgeToEdge?: boolean` with `@default false`. Fix the stale `@default 'primary'` on `iconColor`: the component defaults to `'secondary'` (line 53).

---

### `apps/frontend/src/lib/components/expander/Expander.svelte.test.ts` (NEW test, jsdom)

**Analog:** `apps/frontend/src/lib/components/input/Radio.svelte.test.ts` lines 1-22 (header docblock, `createRawSnippet`, teardown list) and `Tabs.svelte.test.ts` lines 19-33 (mount/flushSync render helper):
```ts
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('$lib/contexts/component', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { Radio } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});
```
- Once the Expander no longer calls `getComponentContext`, the `vi.mock` is unneeded. Keep it only if `Icon` needs it, and check.
- `children: createRawSnippet(() => ({ render: () => '<p data-child>Body</p>' }))`, as in `Alert.svelte.test.ts:56`.
- Cases: the toggle is `button[type="button"]` and its accessible name contains the title. `aria-expanded` is `"false"` → click → `"true"`. `aria-controls` is absent while collapsed, and while expanded it equals the content id, which exists. The content is absent while collapsed. `onExpand`/`onCollapse` fire once per toggle. Enter/Space are proven in Playwright (RESEARCH § Code Examples).

---

### `apps/frontend/src/app.css` (theme CSS)

**Analog:** the `:where(.checkbox)` rule in un-sublayered `@layer utilities` (lines 461-467). Its docblock explains why the rule has to live in that layer:
```css
  /**
   * WCAG 2.1 AA fix (SC 1.4.11, non-text contrast) — an unchecked checkbox is drawn by its border alone. daisyUI 5 draws that border `var(--border)` wide in its nested `@layer utilities { @layer daisyui.l1.l2.l3 }`, and both themes set `--border: 0px`, ... this un-sublayered rule in the same `utilities` layer wins by cascade order. ...
   */
  :where(.checkbox) {
    border-width: 2px;
    border-color: var(--input-color, var(--color-base-content));
  }
```
**Token placement.** The custom-variable blocks at lines 71-82 are where the dead dark block sits, so do not put the token in `[data-theme='dark']`:
```css
/* Custom non-DaisyUI variables per theme */
:root,
[data-theme='light'] {
  --line-color: #d9d9d9;
  ...
}
[data-theme='dark'] {
  --line-color: #262626;
  ...
}
```
Define `--control-edge-color: var(--color-secondary);` under `:root`, so it follows `prefersdark` through `--color-secondary`. Alternatively, write `var(--color-secondary)` directly in the classes.

---

### `apps/frontend/src/lib/components/input/shared.ts` (class constants)

**Analog:** the current lines 11-30. Every constant has a JSDoc saying what it styles:
```ts
/** The row wrapping a single-line input together with its label and badges. */
export const inputContainerClass =
  'flex min-h-touch items-center justify-between gap-2 overflow-hidden rounded-lg bg-[var(--inputBgColor)]';
...
/** The `textarea` element itself. */
export const textareaClass =
  'textarea bg-[var(--inputBgColor)] resize-none px-md py-sm !outline-none disabled:bg-[var(--inputBgColor)] disabled:text-neutral';
```
- Add `border-md border-[var(--control-edge-color)]` to `inputContainerClass`. The row is a plain `div`, so the DaisyUI layer does not apply (Pitfall 4).
- `textareaClass` sits on a DaisyUI `.textarea`, whose sublayered `border: var(--border) …` resets the width. Measure it, and if the utility loses, either add an `app.css` un-sublayered rule alongside `:where(.checkbox)` or move the border to a wrapper.
- Check the Tailwind width token name. The research uses `border-md`, which `Toggle` already uses.

### `apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte` (line 186) and `apps/frontend/src/lib/components/select/Select.svelte` (line 264)

The class strings to extend:
```ts
  const rowInputClass =
    'input input-sm input-ghost grow bg-[var(--inputBgColor)] rounded-lg min-h-touch disabled:border-none disabled:bg-[var(--inputBgColor)] disabled:text-neutral';
```
```ts
  let inputClass = $derived(`w-full max-w-md place-self-center ${onShadedBg ? 'bg-base-100' : 'bg-base-300'}`);
```
`rowInputClass` is on a DaisyUI `.input`, so Pitfall 4 applies: measure it. The existing `disabled:border-none` would remove the edge from disabled fields. Decide on that explicitly, since SC 1.4.11 exempts inactive controls. **Phase 199 FIX-07** owns `MultipleTextPart.svelte`, so touch only the class string and name the overlap in the plan.

---

### `tests/tests/utils/nonTextContrast.ts` (test utility, add `measureBoundaryContrast`)

**Analog:** `measureBorderContrast` (lines 35-88): JSDoc with `@param`/`@returns`, one `locator.evaluate`, and canvas compositing. The new helper must reuse the same in-page paint/read logic rather than copy it. Extract the colour resolution, or walk to the bordered element inside the same `evaluate`:
```ts
export async function measureBorderContrast(locator: Locator): Promise<number> {
  const colours = await locator.evaluate((element): { border: Rgb; background: Rgb } | null => {
    const style = getComputedStyle(element);
    if (!(parseFloat(style.borderTopWidth) > 0) || ['none', 'hidden'].includes(style.borderTopStyle)) return null;
    ...
    for (let node = element.parentElement; node; node = node.parentElement) {
      const colour = getComputedStyle(node).backgroundColor;
      const alpha = alphaOf(colour);
      if (alpha === 0) continue;
      layers.push(colour);
      if (alpha === 255) break;
    }
    ...
  });
  return colours ? contrastRatio(colours.border, colours.background) : 1;
}
```
- `evaluate` callbacks are serialised, so they cannot call module functions. The walk "self or nearest ancestor with a non-zero, non-`none` top border" has to sit inside the callback. One option is an optional `{ nearestBordered: true }` parameter that picks `element` before the existing body runs.
- `measureBorderContrastInSchemes` (lines 96-106) takes the measurer as is. Give it an optional measurer argument, or add a sibling function.

### `tests/tests/utils/nonTextContrast.test.ts` (unit, extend)

**Analog:** the current file (22 lines):
```ts
/**
 * Unit tests for the WCAG contrast ratio behind the non-text contrast assertions.
 *
 * Run: yarn test:unit:tests nonTextContrast
 */
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './nonTextContrast';

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
```
The node-environment config at `tests/vitest.config.ts` has no DOM. If the boundary walk sits inside `locator.evaluate`, export the pure "pick the bordered element" function separately and unit-test it with plain objects or a stubbed `getComputedStyle`. Otherwise its negative control is the E2E test against the borderless row (Pitfall 7).

---

### `tests/tests/specs/contestant/contestant-entry-scan.spec.ts` (E2E, add contrast tests)

**Analog A:** the terms-checkbox test, `tests/tests/specs/a11y/contestant-a11y.spec.ts` lines 476-493. It annotates the ratios and then hard-asserts each scheme:
```ts
  // axe has no rule for non-text contrast (SC 1.4.11), so a box whose border cannot be seen passes the scans above; its border is measured instead.
  test('the unchecked terms checkbox has a border of at least 3:1 contrast in the light and the dark theme', async ({
    page
  }, testInfo) => {
    const termsPage = createContestantTermsOfUsePage(page);
    const ratios = await measureBorderContrastInSchemes(page, async () => {
      await termsPage.open();
      await expect(termsPage.getCheckbox()).not.toBeChecked();
      return termsPage.getCheckbox();
    });
    for (const [scheme, ratio] of Object.entries(ratios))
      testInfo.annotations.push({ type: 'border-contrast', description: `${scheme}=${ratio.toFixed(2)}` });
    for (const [scheme, ratio] of Object.entries(ratios))
      expect(
        ratio,
        `the border contrast of the unchecked terms checkbox in the ${scheme} theme`
      ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
  });
```
**Analog B:** this spec's own non-scan test (lines 411-414) and its `openSignIn` helper (lines 92-97):
```ts
async function openSignIn(page: Page) {
  const loginPage = createContestantLoginPage(page);
  await loginPage.openSignIn();
  await loginPage.signInScriptLoaded();
  return loginPage;
}
...
test("sign-in screen: the typed text and the button are at the body's size", async ({ page }) => {
  const loginPage = await openSignIn(page);
  await loginPage.expectTypedTextAtTheBodySize();
});
```
- The spec header's rigidity line says: "Every element is reached through a page object; the spec names test ids only as reach markers". Add getters such as `getEmailField()` to the fixture, as `termsPage.getCheckbox()` does, rather than calling `page.getByTestId` in the spec.
- Update the `## What it scans` docblock paragraph (line 8, "Beside the scans, one test …").

### `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts` (optional getters)

**Analog:** `expectTypedTextAtTheBodySize` (lines 555-560), which shows the ids already used for the controls:
```ts
    async expectTypedTextAtTheBodySize(): Promise<void> {
      const bodySize = await page.evaluate(() => getComputedStyle(document.body).fontSize);
      await expect(page.getByTestId(ids.email)).toHaveCSS('font-size', bodySize);
      await expect(page.getByTestId(testIds.shared.account.password.field)).toHaveCSS('font-size', bodySize);
      await expect(page.getByTestId(ids.submit)).toHaveCSS('font-size', bodySize);
    },
```
Add the new methods to the surface list in the file docblock (lines 8-55). These testids sit on the `<input>`, whose own border is 0, which is why the boundary helper is needed (Pitfall 5).

---

### `tests/tests/specs/a11y/contestant-a11y.spec.ts` (E2E)

**1. `expandEveryCategory` (lines 449-461), for the Expander plan.** Current:
```ts
/**
 * Expand EVERY category expander on the questions overview.
 *
 * Mirrors `contestantQuestionsOverviewPage.goToQuestion`'s first step rather than reaching for a private helper: an already-open expander's checkbox is left checked by `check()`, so this is idempotent. ...
 */
async function expandEveryCategory(page: Page): Promise<void> {
  const expanders = page.getByTestId(testIds.contestant.questions.categoryExpander);
  const expanderCount = await expanders.count();
  for (let index = 0; index < expanderCount; index++) {
    const checkbox = expanders.nth(index).getByRole('checkbox').first();
    await checkbox.check();
    await expect(checkbox).toBeChecked();
  }
}
```
→ `const toggle = expanders.nth(index).locator('button[aria-expanded]').first();`. Click only when it reads `"false"` (or read the attribute and branch outside `test()`; the `playwright/no-conditional-in-test` lint applies only inside test bodies), then `toHaveAttribute('aria-expanded', 'true')`. Better still, call the overview fixture's `expandAllCategories` once it is migrated, so the logic lives in one place.

**2. Unsaved-changes logout scans, for the scan plan.** Add entries to `CONTESTANT_AXE_ROUTES` (the table starts at line 113, entry shape below) for `cand-profile` (lines 161-178) and `cand-question` (lines 197-212):
```ts
  {
    name: 'cand-profile',
    fixture: 'raw',
    routeId: 'ContestantAppProfile',
    contentTestId: testIds.contestant.profile.infoItem,
    postLoginTestId: testIds.contestant.profile.identity,
    reach: async (page) => {
      const identity = page.getByTestId(testIds.contestant.profile.identity);
      await expect(identity).toHaveAttribute('data-name-state', 'locked-confirmed', { timeout: TIMEOUTS.slowPage });
      ...
    }
  },
```
- The base candidate's name is **locked-confirmed**, so the dirty edit has to be an info question. Use `createContestantProfilePage(page).commitQuestion(label, value)`; `fillFirstName` cannot be used.
- The clock and the press: `createHeaderLogout(page)` from `tests/tests/fixtures/shared/headerLogout.fixture.ts` provides `installClock()` (line 195) and `pressExpectingDialog()` (lines 209-212). The button is `testIds.shared.header.logout`. Alternatively, call `page.clock.setFixedTime(new Date())` through a `holdClockStill`-equivalent first. The precedent is `contestantLogoutButton.fixture.ts` lines 76-89:
```ts
    async holdClockStill(): Promise<void> {
      await page.clock.setFixedTime(new Date());
    },
    async openDialog(): Promise<void> {
      await page.getByTestId(testIds.contestant.home.logout).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
    }
```
  The `headerLogout` steps target the header button, while `contestantLogoutButton` targets the home button. A `holdClockStill()` step on `headerLogout` mirroring the one above is the clean addition. Never press the modal's Log out (Pitfall 6).
- Assert the state before the scan: `headerLogout.expectModalSaysUnsavedAlone()`. It is used in `contestant-entity-selection.spec.ts:521` and proves that the modal shows `common.logoutUnsavedChanges`, so the scan covers the unsaved state and not a tasks-left state.
- The comment shape to copy, from `perm-unnominated-entities.spec.ts` lines 881-884: the anchor is under the dialog because "The dialog carries no test id", and the clock is held "so the count never ends".

**3. Docblock "Known gaps" table (lines 72-81).** Remove the questions-intro row, which is now scanned in `perm-unnominated-entities`. Replace the `PreventNavigation` row with a "stated limit": the native `window.confirm` cannot be scanned, its behaviour is asserted by `contestant-profile` `leaveThroughMenu` and `save-and-leave.spec.ts`, and the logout modal's unsaved state is now scanned. Update the "Scans seventeen surfaces … (34 scans)" count in line 4.

**4. Profile edge measurement (Wave 2).** Copy the terms-checkbox test shape (lines 476-493) under the project's own session, measuring a profile info field through the boundary helper.

---

### `tests/tests/specs/perm/perm-unnominated-entities.spec.ts` (E2E, new `nominated-questions-empty` entry)

**Analog:** `nominated-home` (lines 853-878) in `UNLOCKED_SCANS`. These are the same state steps, with the questions page opened in place of the home:
```ts
  {
    // The home of a candidate with a nomination and nothing answered: ...
    // Anchor on the explanation; marker: the reason sentence, whose reason the reach reads.
    name: 'nominated-home',
    fixture: 'raw',
    routeId: 'ContestantAppHome',
    contentTestId: testIds.contestant.home.statusMessage,
    postLoginTestId: testIds.contestant.home.closedReason,
    reach: async (page) => {
      const { contestantEntityPages, contestantHomePage } = noNominationPagesOf(page);
      await setNominationState(UNNOMINATED_CANDIDATE_EDITOR.grant, 'pending');
      await setAnswers(UNNOMINATED_CANDIDATE_EDITOR.grant, { requiredInfo: false, opinions: 'none' });
      await setContestantEditing('open');
      await contestantEntityPages.openHome(UNNOMINATED_CANDIDATE_EDITOR.grant);
      await contestantEntityPages.expectOnHome(UNNOMINATED_CANDIDATE_EDITOR.grant);
      ...
    }
  },
```
- The new entry uses `routeId: 'ContestantAppQuestions'`, `contentTestId: testIds.contestant.questions.intro` (`'contestant-questions-intro'`, `testIds.ts:221`) and `postLoginTestId: testIds.contestant.questions.start` (`'contestant-questions-start'`, `testIds.ts:207`). Check the exact key path in `testIds.ts`.
- The entries are declared by the existing loop at lines 964-966 (`for (const entry of UNLOCKED_SCANS) declareScans(entry);`), so no new describe is needed. Check whether `noNominationPagesOf` returns a questions-page opener; if not, add one there rather than calling `page.goto` in the spec.
- Update the header docblock count at line 12 ("Scans: seven states …").

---

### `tests/tests/specs/a11y/a11y-smoke.spec.ts` (E2E, Tabs keyboard tests)

**Analog:** `navigation-a11y — focus lands on heading after Q→Q nav` (lines 305-334) and the route announcer test (lines 296-303). Both use `voterJourneyTest` with a prepared voter page:
```ts
voterJourneyTest('navigation-a11y — route announcer is route-derived', async ({ locatedVoterPage: page }) => {
  // locatedVoterPage parks on the /questions intro (located, not answered).
  await assertRouteDerivedAnnouncer(page);
});
```
- Results tabs: `voterJourneyTest('…', async ({ answeredVoterPage: page }) => …)`. The fixture name is used at line 208. Get the tablist with `page.getByTestId(testIds.voter.results.…entityTabs)` (`data-testid="voter-results-entity-tabs"` on the layout's Tabs). Focus the selected tab, press ArrowRight, then assert `toHaveURL` with the other plural, the new tab `toBeFocused()` and `aria-selected="true"`. Pitfall 1: jsdom cannot reproduce the focus steal, so this test is the real proof.
- Drawer tabs: open the drawer as the `voter-detail-drawer` settle does (lines 127-134), then use Arrow/Home/End inside `getByRole('dialog').getByRole('tablist')`.
- **Comment at line 153** (Expander plan). It says: "`getFilter()` auto-expands through the Expander's internal `role=checkbox, name=/expand or collapse/i` toggle — never click an Expander header directly". Rewrite it to say the disclosure button with `aria-expanded`.

---

### Expander test-site fixtures (Expander plan)

**`tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts`.** `expandAllCategories` (lines 58-66) uses `getByRole('checkbox').first()` → `.check()` → `toBeChecked()`. The category accessor (lines 135-147) uses `click()` and `expectExpanded(state)` → `toBeChecked({ checked: state })`. Replace them with `expander.getByRole('button', { expanded: … })` or `locator('button[aria-expanded]')` and `toHaveAttribute('aria-expanded', String(state))`. Rewrite the comment at line 141 ("The Expander wraps a single role=checkbox per collapse").

**`tests/tests/fixtures/voter/entityFilters.fixture.ts` lines 182-190:**
```ts
        const toggle = row.getByRole('checkbox', { name: /expand or collapse/i }).first();
        await expect(toggle).toBeVisible({ timeout: 2_000 });
        const isExpanded = await toggle.isChecked();
        if (!isExpanded) {
          await toggle.click();
        }
```
→ `row.locator('button[aria-expanded]').first()` and `(await toggle.getAttribute('aria-expanded')) === 'true'`. Filter rows hold option checkboxes, so do not select the toggle by role checkbox or by a bare `button`. Also update the JSDoc at line 172.

**`tests/tests/fixtures/contestant/contestantTermsOfUsePage.fixture.ts` lines 201-210.** `page.getByRole('checkbox', { name: /expand or collapse/i })` + `.check()` → `page.getByRole('button', { name: <terms expander title> })` + click + `aria-expanded="true"`. The JSDoc at line 202 names the checkbox and must change too. Watch out: the terms view also has the consent **checkbox**, which the old selector excluded by name.

**`tests/tests/fixtures/voter/questionInfo.fixture.ts` line 108:** `argumentsExpander.getByRole('checkbox').click()` → `getByRole('button').first().click()`. Rewrite the comment at line 105. Lines 81-89 click the wrapper testid `voter-questions-info-button`, which works only while the click centre lands on the button (collapsed). Verify this in the `voter-journey` run. The comment at `voter-journey.spec.ts:665` ("Expander is a checkbox input inside the wrapper div…") must be rewritten.

## Shared Patterns

### Component conventions (Svelte 5)
**Source:** `Tabs.svelte` lines 1-39, `Expander.svelte` lines 1-62.
**Apply to:** Tabs, Expander.
- `<!--@component … -->` docstring with `### Properties`, `### Callbacks`, `### Accessibility` and `### Usage`. The docs generator reads it, so run `yarn workspace @openvaa/docs generate:docs` afterwards and re-check `.claude/skills/components/SKILL.md`.
- Props are typed by the co-located `.type.ts`, `let { …, ...restProps }: XProps = $props();`, and `concatClass(restProps, baseClasses)` on the root so that the caller's classes win.
- Accepted warnings use the comment shape at `Expander.svelte` lines 74-75. A new accepted warning uses `// svelte-warning: accepted — …`.

### Component unit tests (jsdom)
**Source:** `Tabs.svelte.test.ts` lines 5-33, `Radio.svelte.test.ts` lines 1-22, `Alert.svelte.test.ts:56`.
**Apply to:** Tabs, Expander, and the focus carve-out tests.
- `mount` + `flushSync` + `unmount` in `afterEach`, `KeyboardEvent` dispatched with `bubbles: true`, and `vi.mock('$lib/contexts/component', …)` only when the component reads the context. No `@testing-library`.

### Axe scan entries
**Source:** `tests/tests/utils/contestantAxeScan.ts` (`declareScans`, `ContestantAxeRoute`) and `tests/tests/utils/entryAxeScan.ts` (`declareEntryScans`). Entry shapes: `contestant-a11y.spec.ts` lines 113-178 and `perm-unnominated-entities.spec.ts` lines 790-905.
**Apply to:** every new scan.
- Fields: `name`, `fixture: 'raw'`, `routeId`, `contentTestId` (anchor), `postLoginTestId` (marker), `reach`. Comment lines go above the entry, in this order: state, anchor, marker. The dark twin and the title `axe accessibility scan — <name>` / `… (dark)` come from `declareScans`. Never write a hand-made `AxeBuilder`: `scripts/assert-a11y-scan-wiring.mjs` gates that.

### Non-text contrast assertion
**Source:** `contestant-a11y.spec.ts` lines 476-493 and `nonTextContrast.ts` lines 21-22, 96-106.
**Apply to:** all A11Y-09 tests.
- `measureBorderContrastInSchemes(page, open)`, then push `testInfo.annotations` per scheme, then a hard `expect(ratio, msg).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM)` per scheme. Do not gate on axe for this.

### Logout modal without signing out the shared session
**Source:** `contestantLogoutButton.fixture.ts` lines 76-89, `perm-unnominated-entities.spec.ts` lines 879-904, `headerLogout.fixture.ts` lines 183-212.
**Apply to:** the A11Y-10 unsaved-logout scans.
- Hold the clock before the press, wait for `getByRole('dialog')`, and never press the modal's Log out.

### Fixture rigidity contract
**Source:** fixture headers, e.g. `contestantLogoutButton.fixture.ts` line 19.
**Apply to:** every fixture touched.
- No `expect.soft`, no `try/catch` around `expect`, and no `.catch(() => null)` on assertion-bearing interactions. Keep each fixture's surface list in its docblock up to date.

### Comment hygiene
**Apply to:** every touched file under `apps/` and `tests/`. Several existing comments describe the old checkbox (`Expander.svelte` line 14, `Expander.type.ts`, the fixture comments listed above, `a11y-smoke.spec.ts:153`, `voter-journey.spec.ts:665`). Rewrite them in the present tense with no history: never "previously a checkbox".

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `apps/frontend/src/lib/components/tabs/tabPanel.ts` | utility | transform | No helper anywhere returns ARIA attribute objects. Follow `tabKey.ts`'s shape and RESEARCH Pattern 1 |

There is also no existing roving-tabindex or arrow-key handler in `apps/frontend/src/lib/components` to copy from. The Tabs keydown handler follows RESEARCH Pattern 1, not a codebase analog.

## Metadata

**Analog search scope:** `apps/frontend/src/lib/components/{tabs,expander,input,select,alert,modal/drawerHost}`, `apps/frontend/src/lib/dynamic-components/{entityDetails,logoutButton}`, `apps/frontend/src/lib/utils/focusNavigationTarget*`, the results `[[entityTab=etPl]]/+layout.svelte`, `apps/frontend/src/app.css`, `tests/tests/utils/nonTextContrast*`, `tests/tests/specs/{a11y,contestant,perm,voter}`, `tests/tests/fixtures/{contestant,voter,shared}`
**Files scanned:** about 30
**Pattern extraction date:** 2026-11-28
