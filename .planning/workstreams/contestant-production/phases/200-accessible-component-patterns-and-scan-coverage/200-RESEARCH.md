# Phase 200: Accessible Component Patterns and Scan Coverage - Research

**Researched:** 2026-11-28
**Domain:** Svelte 5 component accessibility (WAI-ARIA tabs and disclosure), WCAG 2.1 SC 1.4.11 non-text contrast in a DaisyUI 5 / Tailwind 4 theme, Playwright + axe scan coverage
**Confidence:** HIGH for the codebase findings (read from the tree). MEDIUM for the APG details: w3.org could not be reached from this session, so they come from training knowledge, a search summary and the axe-core source in `node_modules`.

<user_constraints>
## User Constraints (from CONTEXT.md)

No CONTEXT.md exists: the operator chose to plan without discuss-phase, and to skip the UI-SPEC. The binding constraints are therefore the ROADMAP's Phase 200 success criteria and its standing rules, quoted here:

### Locked (ROADMAP § Phase 200)
1. Form-control edges on the shaded page measure at least 3:1 against it, in light and dark themes, by a computed-contrast test (A11Y-09).
2. The prevent-navigation modal and the empty-answer candidate states are in the axe scan and pass (A11Y-10).
3. The Tabs component has the tablist/tab/tabpanel roles, a roving tabindex, and arrow, Home and End keys, shown by a keyboard test (A11Y-11).
4. The Expander is a disclosure: a button with `aria-expanded` controlling its region, operable by Enter and Space, shown by a keyboard test (A11Y-12).
- **Operator:** none (the manual checks are in Phase 206).
- Phase 205 builds on this phase's Expander and Tabs.

### Standing rules (ROADMAP, inherited)
- Cardinal E2E rule. Within the phase, targeted per-project runs: each new or rewritten test red first, then green, plus one targeted green run after each plan's last code commit. The phase's final plan makes one complete full-suite run, judged against the last full run with the summed test-count deltas.
- The closing full run waits for PERF-05 (Phase 197) to be green.
- Every new user-facing string ships in all seven locales (`da, en, et, fi, fr, lb, sv`).
- Every new or changed surface passes the WCAG 2.1 AA axe gate of the authenticated scan family.
- A guard, test or check counts only once it has been seen failing (negative control).
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file.

### Claude's Discretion
Everything not fixed above: the Tabs API shape, the boundary-colour token, where each new test lives, and how A11Y-10's "prevent-navigation modal" is read. Open Question 1 covers the last of these.

### Deferred Ideas (OUT OF SCOPE)
- The manual keyboard and screen-reader walk (Phase 206, A11Y-08/A11Y-13).
- The focus ring's own contrast (SC 2.4.7). The A11Y-09 todo excludes it explicitly.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| A11Y-09 | Form-control edges on the shaded page meet 3:1 contrast | § Control edges: the `Input` row, `textarea`, `Select` and `MultipleTextPart` draw no border, because both themes set `--border: 0px`, so their only boundary is a fill at 1.25:1 (light) and 1.32:1 (dark). The fix is a 1px border in a token derived from `--color-secondary`. The existing helper `tests/tests/utils/nonTextContrast.ts` measures it. |
| A11Y-10 | Prevent-navigation modal and empty-answer states scanned | § Scan coverage: `PreventNavigation` now raises the browser's own `window.confirm`, which no axe scan can reach. Its only DOM modal is the logout modal's unsaved-changes state. The questions empty-state intro can be reached in `perm-unnominated-entities` with no change to the dataset. The logout dialog over incomplete answers is already scanned there. |
| A11Y-11 | Tabs follow the APG tabs pattern | § Tabs: two consumers, one local-state and one navigation-driven. The navigation-driven one meets a focus-steal from the root `afterNavigate` focus reset, which has to be handled. |
| A11Y-12 | Expander follows the disclosure pattern | § Expander: 7 consumers and 6 test sites drive the internal checkbox. The DaisyUI `collapse` classes have to go, because `.collapse-content` is `content-visibility:hidden` without the checkbox. |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- WCAG 2.1 AA compliance is required, and the axe scan family is a gate. `scripts/assert-a11y-scan-wiring.mjs` (in `yarn test:e2e` and lint) statically checks the scan projects and their wiring. Add scans through `declareScans` / `declareEntryScans`, never through a hand-rolled axe builder.
- Svelte 5 runes. Props come from a co-located `.type.ts`. Classes are forwarded with `concatClass`, which merges with tailwind-merge and lets the caller win. Every directory has an `index.ts` barrel, and every component has an `@component` docstring (the docs generator reads it). After changing a component, run `yarn workspace @openvaa/docs generate:docs` and re-check `.claude/skills/components/SKILL.md` (checklist in the skill).
- Never destructure reactive context accessors, and never alias `dataRoot`. This matters in `EntityDetails` and the results layout if either is touched.
- Comment hygiene: no historical narrative, no `.planning` paths or plan/decision ids in code comments.
- Accepted Svelte warnings use the `// svelte-warning: accepted — …` format.
- Use TypeScript strictly, with no `any`. All user-facing strings are localised.
- E2E: `openvaa-stack-up` first in this cloud box, then `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project <p>`. The wrapper keeps only its last `--project`, so make one run per project. `E2E_SLOW_HOST=1` is set.
- Results-navigation invariants: do not add a tracked URL read to the `(located)` load. Do not let a named View Transition run while a modal is open. `Tabs`' `transitionOnChange` already goes through the `shouldAnimate` gate; keep it there.

## Summary

The phase has four independent pieces of component and test work. All of it is code the repository already owns, and no new package is needed.

1. **Tabs** (`apps/frontend/src/lib/components/tabs/Tabs.svelte`). Today it renders `<ul role="tablist">` with focusable `<li role="tab" tabindex="0">`, with no `aria-selected`, no `aria-controls`, no tabpanel, no roving tabindex and no arrow keys. It has two consumers. `EntityDetails.svelte` switches tabs by local state (voter drawer and Contestant preview). The results entity-tab layout switches tabs by `goto()`. The trap is in the navigation-driven one: after `goto()` the root layout's `afterNavigate` calls `focusNavigationTarget()`, which on the next frame moves focus to the page's `<h1>` and pulls it off the tab an arrow key just moved to. The roving pattern cannot work there until that reset leaves a tablist's focus alone.
2. **Expander** (`apps/frontend/src/lib/components/expander/Expander.svelte`). Today it is a DaisyUI `collapse` driven by a hidden `<input type="checkbox" aria-label="Expand or collapse this section">`. The refactor is a `<button type="button" aria-expanded>` named by the title. The DaisyUI `collapse`/`collapse-title`/`collapse-content` classes must be removed, not kept: `.collapse-content` is `content-visibility:hidden` unless a checked checkbox sibling, `.collapse-open` or a focused `[tabindex]` parent opens it. Six E2E sites drive the old checkbox by role, and all of them must move to the button: four fixtures, `contestant-a11y.spec.ts` `expandEveryCategory` and a comment in `a11y-smoke.spec.ts`.
3. **Control edges (A11Y-09).** Both DaisyUI themes set `--border: 0px`, so `.input`/`.select`/`.textarea` borders draw nothing. The app's `Input` row has no border either: it is a rounded fill, `bg-[var(--inputBgColor)]`, base-100 on the shaded base-300 page. That boundary measures **1.25:1 light, 1.32:1 dark**. The checkbox was fixed the same way in Phase 178 (`app.css` `:where(.checkbox)` rule), and a computed-contrast helper with a passing test already exists (`tests/tests/utils/nonTextContrast.ts`, used for the terms checkbox). The fix is a 1px border on the control row in a token derived from `--color-secondary`: 4.60:1 light and 4.72:1 dark against base-300. One latent bug matters for the token's placement: the `[data-theme='dark'] { --line-color … }` block never applies, because the app sets no `data-theme` attribute and dark comes from DaisyUI's `prefersdark` media query.
4. **Scan coverage (A11Y-10).** The "PreventNavigation unsaved-changes modal" of the 2026-08 todo no longer exists as DOM. `PreventNavigation.svelte` now calls `window.confirm`, which axe cannot scan. The DOM modal that unsaved changes do raise is the **logout modal in its unsaved-changes state**, which is named by `common.logoutUnsavedChanges`. It is functionally tested in `contestant-entity-selection` and scanned nowhere. The empty-answer **questions intro** (`completion === 'empty'`, `contestant-questions-intro` with `contestant-questions-start`) is reachable without touching `e2e/base`: `perm-unnominated-entities` already drives `setAnswers(…, { requiredInfo: false, opinions: 'none' })` and scans the home in that state, so a scan entry belongs there. The **logout dialog over incomplete answers** is already scanned there (`nominated-home-logout-dialog`, light and dark), so that half of the todo only needs to be recorded as covered.

**Primary recommendation:** Four plans. In wave 1: Tabs (A11Y-11) together with the focus-reset carve-out; Expander (A11Y-12) together with its fixtures; control edges (A11Y-09) together with contrast tests in `contestant-entry-scan`. In wave 2: scan coverage (A11Y-10) in `contestant-a11y.spec.ts` and `perm-unnominated-entities.spec.ts`, followed by the phase's full run.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Tabs roles, roving tabindex, arrow/Home/End | Browser / Client (`lib/components/tabs`) | — | Pure presentational component behaviour |
| Tab panel identity (`role=tabpanel`, `aria-labelledby`) | Browser / Client (consumers: `EntityDetails`, results `+layout.svelte`) | — | The panel is rendered by each caller, not by `Tabs` |
| Not stealing focus after a tab-triggered `goto()` | Browser / Client (`lib/utils/focusNavigationTarget.ts`, root `+layout.svelte`) | — | The root `afterNavigate` focus reset owns post-navigation focus |
| Disclosure semantics | Browser / Client (`lib/components/expander`) | — | Component markup only |
| Control boundary colour | CDN / Static (CSS: `apps/frontend/src/app.css`, `lib/components/input/shared.ts`) | — | Theme tokens and utility classes. The `staticSettings.colors` copy is not read by CSS |
| Contrast measurement | E2E (`tests/tests/utils/nonTextContrast.ts`) | — | Needs real computed styles. jsdom computes no layout or colours |
| Scan coverage | E2E (`tests/tests/specs/a11y/*`, `specs/perm/perm-unnominated-entities.spec.ts`) | Dataset (`perm-unnominated-entities` state steps) | Scans go through the shared gate |

## Standard Stack

### Core (all already installed; versions read from `node_modules`)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| svelte / @sveltejs/kit | repo catalog | Components | Project framework |
| daisyui | 5.7.46 [VERIFIED: node_modules/daisyui/package.json] | Theme and component classes | Project theme |
| tailwindcss | 4.3.3 [VERIFIED: node_modules/tailwindcss/package.json] | Utilities, `@theme` | Project styling |
| @axe-core/playwright / axe-core | 4.13.0 [VERIFIED: node_modules] | WCAG scan | Already the scan core (`tests/tests/utils/axeScan.ts`) |
| @playwright/test | repo catalog | E2E and keyboard tests | Project E2E |
| vitest + jsdom | catalog / ^30.1.1 [VERIFIED: apps/frontend/package.json] | Component tests (`mount`/`flushSync`, `KeyboardEvent`) | Pattern of `Tabs.svelte.test.ts` and `DrawerHost.svelte.test.ts` |

No `@testing-library/*` is installed, and none is needed. Component tests mount with `svelte`'s `mount` and dispatch `KeyboardEvent`s, as `Tabs.svelte.test.ts` and `DrawerHost.svelte.test.ts` already do.

**Installation:** none.

## Package Legitimacy Audit

This phase installs no external package, so slopcheck was not run and nothing is gated.

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
keyboard / pointer
      │
      ▼
 ┌──────────────┐   ArrowLeft/Right/Home/End: move focus (roving tabindex)
 │ Tabs (button │──── automatic activation ──► activate(tab) ──┬─► local state (EntityDetails)
 │ role=tab)    │                                              │       └─► {#if activeContent} panel in role=tabpanel
 └──────────────┘                                              └─► onChange → goto(buildListRoute, {noScroll})
                                                                        │
                                                    root +layout afterNavigate
                                                                        │
                                                         focusNavigationTarget()
                                                    ┌──────────── is activeElement inside [role=tablist]? ──┐
                                                    │ yes: leave focus on the tab                          │ no: focus [data-focus-on-nav] ?? h1
                                                    ▼                                                      ▼
                                       results layout children in role=tabpanel (aria-labelledby = active tab id)

 Expander:  <div wrapper data-testid>  ─ <button type=button aria-expanded aria-controls?> title + icon
                                        └ {#if expanded} <div id=contentId> children

 Control edge:  page bg (base-300 shaded | base-100) ── 1px border (--color-secondary-derived token) ── row fill (--inputBgColor)
                     measured by nonTextContrast.measureBorderContrast (border vs nearest opaque ancestor bg)
```

### Recommended file layout (existing directories)
```
apps/frontend/src/lib/components/tabs/
├── Tabs.svelte            # rewritten: div role=tablist > button role=tab
├── Tabs.type.ts           # + id?: string, activation?; restProps typed as div
├── tabPanel.ts            # NEW (recommended): tabPanelAttributes(id, tabs, activeKey)
├── Tabs.svelte.test.ts    # extended: aria, roving, keys
└── index.ts               # export tabPanel
apps/frontend/src/lib/components/expander/
├── Expander.svelte        # rewritten on <button>
├── Expander.type.ts       # title: string | Snippet (optional), edgeToEdge? (optional)
└── Expander.svelte.test.ts  # NEW
apps/frontend/src/lib/utils/focusNavigationTarget.ts (+ .test.ts)  # tablist carve-out
```

### Pattern 1: APG tabs with automatic activation
**What:** a `role="tablist"` container holding `role="tab"` elements. The selected tab has `aria-selected="true"` and `tabindex="0"`; every other tab has `aria-selected="false"` and `tabindex="-1"`. ArrowRight/ArrowLeft move to the next/previous tab and wrap. Home/End move to the first/last tab. With automatic activation, moving focus also selects. Each tab has `aria-controls` pointing to its panel, and the panel has `role="tabpanel"` and `aria-labelledby` pointing to its tab. The panel gets `tabindex="0"` when its first content is not focusable. [ASSUMED: APG Tabs pattern from training knowledge. w3.org was unreachable from this session. A search summary confirmed manual vs automatic activation and the roving tabindex of APG-conforming implementations: CITED w3.org/WAI/ARIA/apg/patterns/tabs/ via search excerpt.]

**When to use:** both consumers. Automatic activation for both: panels render without latency, and the results switch is a client-side `goto()` whose `(located)` load does not rerun (invariant).

**Example (shape, not final code):**
```svelte
<!-- Tabs.svelte -->
<div role="tablist" {...concatClass(restProps, '…existing classes…')} onkeydown={handleKeydown}>
  {#each tabs as tab, index}
    {@const selected = tabKey(tab) === activeKey}
    <button
      type="button"
      role="tab"
      id="{baseId}-tab-{index}"
      aria-selected={selected}
      aria-controls="{baseId}-panel"
      tabindex={selected ? 0 : -1}
      data-testid="tab-{index}"
      class="…existing btn classes…"
      onclick={() => activate(tab)}>
      <span class="uc-first">{tab.label}</span>
    </button>
  {/each}
</div>
<script>
  function handleKeydown(e: KeyboardEvent) {
    const i = /* index of the event target among the tab buttons */;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    buttons[next].focus();
    activate(tabs[next]);
  }
</script>
```
- A native `<button>` gives Enter and Space activation for free, so the `onkeyup`/`onkeydown` Enter/Space handlers go away.
- Keep `data-testid="tab-{index}"` on the element carrying `role="tab"`. `perm-localisation-positive.spec.ts:306` clicks `getByTestId('tab-1')`.
- The tablist needs an accessible name only if more than one tablist can be on the page. axe does not require one. Pass `aria-label` through `restProps` at the call sites if wanted.
- Switching from `<ul>` to `<div>` drops the `ul` base styles in `app.css` (`pl-lg list-disc text-primary`). The tablist already overrides `px-0`, so check the visual result.

**The panel:** each consumer marks its own panel. Recommended helper:
```ts
// tabPanel.ts
export function tabPanelAttributes(id: string, tabs: Array<Tab>, activeKey?: string) {
  const index = Math.max(0, tabs.findIndex((t) => tabKey(t) === activeKey));
  return { role: 'tabpanel', id: `${id}-panel`, 'aria-labelledby': `${id}-tab-${index}`, tabindex: 0 } as const;
}
```
- **EntityDetails:** wrap the `{#if activeContent === …}` chain in one `<div {...tabPanelAttributes(…)}>`, only when `contentTabs.length > 1` (with a single tab there is no tablist). Keep the inner `data-testid="voter-entity-detail-*"` wrappers; fixtures read them.
- **Results layout:** put the attributes on an **always-present** wrapper around `{@render children()}`, as conditional attributes (`role={entityTabs.length > 1 ? 'tabpanel' : undefined}` and so on), not a conditional element. A conditional element would remount the subtree when the tab count changes, and `voter-results-redraw` asserts the container node survives a tab switch.
- One shared panel id that every tab's `aria-controls` points at is the pragmatic choice when only the active panel is rendered. axe-core 4.13 skips validating `aria-controls` when `aria-selected="false"` or `aria-expanded="false"` [VERIFIED: node_modules/axe-core/axe.js:27530, `preChecks['aria-controls']`], so unselected tabs pointing at the panel never fail.

### Pattern 2: Focus reset carve-out for tab-driven navigations
**What:** `focusNavigationTarget()` (`apps/frontend/src/lib/utils/focusNavigationTarget.ts`) runs on every `afterNavigate`. On the next animation frame it focuses `[data-focus-on-nav] ?? h1`. When the user moved focus with an arrow key in the results tablist and that activation called `goto()`, the reset pulls focus to the `<h1>`, and the next ArrowRight does nothing.
**Fix:** in `focusIfPresent`/`schedule`, return without moving focus when `doc.activeElement?.closest('[role="tablist"]')`. A tab is an in-page control whose activation changes the panel, and APG wants focus to stay on it. Extend the existing `focusNavigationTarget.test.ts` with a case, seen failing first.
**Side effect to accept:** a pointer click on a results tab now leaves focus on the tab instead of moving it to the h1, which is APG-correct. No spec waits for the h1 focus after a tab switch: `waitForNavigationFocusReset` is used only after full page loads in `voter-prefs-tracking`, `voter-tracking-consent-free` and `analytics-gpc` (grep checked). Safari does not focus buttons on click, so there the reset still runs. Harmless.
**Alternative rejected:** manual activation for the results tabs. Enter still calls `goto()`, so focus is still stolen. It does not avoid the carve-out.

### Pattern 3: Disclosure (Expander)
**What:** a `<button type="button" aria-expanded={expanded} aria-controls={expanded ? contentId : undefined}>` whose content is the title and the decorative icon (`Icon` is `aria-hidden` by default [VERIFIED: Icon.svelte:89]), followed by `{#if expanded}<div id={contentId}>…</div>{/if}`. A native button handles Enter and Space, so no key handlers are needed. [ASSUMED: APG Disclosure pattern from training knowledge.]
- **Keep `{#if expanded}`** (content absent while collapsed). The fixtures and scans depend on it: `contestant-a11y` `cand-questions` notes that cards are absent until expanded, `questionInfo.fixture` expands before reading the arguments, and filter bodies are lazily imported. Do not switch to `hidden`/`<details>`. Playwright `toHaveCount` counts hidden nodes, so counts such as `expectQuestionsListed` would change.
- `aria-controls` is set only while expanded, because a reference to an absent id is invalid ARIA. axe 4.13 would tolerate it with `aria-expanded="false"` (verified above), but the conditional form is correct whatever the axe version.
- `type="button"` is required: an Expander inside a `<form>` would submit it.
- **Remove the DaisyUI `collapse`, `collapse-title` and `collapse-content` classes.** [VERIFIED: node_modules/daisyui/components/collapse.css] `.collapse-content{content-visibility:hidden;…}` is reopened only by `input:checked ~`, `.collapse-open`, `[open]` or `[tabindex]:focus-within`. Without the checkbox the content would render invisible. `.collapse` also sets `overflow:hidden`, which clips the button's focus outline. That clipping is also the root of the todo's edge-to-edge complaint. Re-express the variant paddings and typography in plain Tailwind on the button and the content div.
- Remove `getComponentContext()` and the `common.expandOrCollapse` aria-label. The key **stays** in the catalog, because `QuestionOpenAnswer.svelte:68` uses it.
- Keep `...restProps` (including `data-testid`) on the outer wrapper `<div>`. Fixtures scope by it (`contestant-questions-category-expander`, `entity-filter-row`, `voter-questions-arguments`, `voter-questions-info-button`).
- No `role="region"`: with many expanders on a page (filters, categories) regions become landmark noise. APG makes the region optional.
- **Discretion (from todo #341, which this phase closes):** a `title` snippet alongside the string shorthand, for the badges Phase 205 may use, and an `edgeToEdge` option applied to wrapper, button and content. Removing `.collapse`'s overflow makes it straightforward. Do both, or split them into a new todo, so the closed todo carries no hidden remainder.
- Optional `headingLevel` prop wrapping the button in `<hN>` (the APG accordion structure), useful for the `category` variant. Discretion.

### Pattern 4: Control-edge token
**What:** one 1px border on each control's visible boundary, in a colour derived from a DaisyUI theme variable so it switches with `prefersdark`.
```css
/* app.css, @layer utilities (same reason as the existing :where(.checkbox) rule) */
:root { --control-edge-color: var(--color-secondary); }  /* or put the var() directly in the classes */
```
```ts
// input/shared.ts
export const inputContainerClass = '… rounded-lg border-md border-[var(--control-edge-color)] bg-[var(--inputBgColor)]';
export const textareaClass = 'textarea border-md border-[var(--control-edge-color)] …';
```
- Contrast of the candidate colours [VERIFIED: computed in this session with the WCAG formula from the hex values in app.css]:

| colour | light vs base-100 / base-200 / base-300 | dark vs base-100 / base-200 / base-300 |
|---|---|---|
| fill only (today) | 1.25 (base-100 vs base-300) | 1.32 |
| `--line-color` | 1.41 / 1.27 / 1.13 | 1.39 / 1.24 / 1.05 |
| base-content 60 % | 3.69 / — / 3.40 | 4.89 / — / 4.47 |
| **secondary** | **5.74 / 5.15 / 4.60** | **6.25 / 5.59 / 4.72** |
| primary | 8.33 / 7.47 / 6.68 | 6.16 / 5.52 / 4.65 |
| neutral | 12.63 / — / 10.13 | 13.08 / — / 9.88 |

  `secondary` clears 3:1 with margin on every page background in both themes and reads as a quiet grey edge. A downstream instance that recolours `secondary` keeps an edge that follows its own palette.
- **Do not** put the new variable in the `[data-theme='dark']` block. [VERIFIED: grep for `data-theme` in apps/frontend/src finds no setter, and the built CSS shows DaisyUI's dark theme under `@media (prefers-color-scheme:dark){:root:not([data-theme])…}`.] The existing `--line-color`/`--progress-*` dark values never apply. That is a pre-existing defect: record it in a todo, or fix it, by moving the block under `@media (prefers-color-scheme: dark)`, at the planner's choice.
- `staticSettings.colors` is a parallel copy and is not read by CSS: only the `theme-color` meta and `ensureColors.ts` read it. No `staticSettings` key is needed if the token derives from `--color-secondary`.

**Controls in scope** (grep of `apps/frontend/src`):
| Control | Where its boundary is drawn | Today | Action |
|---|---|---|---|
| `Input` single-line kinds (email, password, text, url, number, date, select kind) | `inputContainerClass` row (`input/shared.ts`) | fill only | add border |
| `Input` textarea kinds | `textareaClass` | fill only | add border |
| `MultipleTextPart` items | own class string (`parts/MultipleTextPart.svelte:186`) | fill only | add border (**overlaps Phase 199 FIX-07**) |
| `RegistrationCodeField`, `EmailField`, `PasswordSignIn` | all build on `Input` | — | covered by the row |
| `Select.svelte` (combobox) | `inputClass` line 264 | fill only | add border |
| `Radio` / `RadioGroup` | `radio radio-primary border` | 1px primary (6.68 light / 4.65 dark vs base-300) | measure only |
| `QuestionChoices` radio/checkbox | `border-lg` primary | passes | measure only if cheap |
| `.checkbox` | `app.css :where(.checkbox)` (Phase 178) | 2px base-content | already tested |
| `Toggle` | `border-md border-neutral` | passes | none |

### Anti-Patterns to Avoid
- Keeping `role="tab"` on `<li>` with `tabindex="0"` everywhere: every tab is then a tab stop, which is exactly the defect.
- A per-tab `{#if}` panel element whose id changes with the tab: `aria-labelledby` dangles during the swap. Use one stable panel element.
- Adding `role="tabpanel"` as a conditional wrapper in the results layout: it remounts the subtree (see Pattern 1).
- Driving the Expander from a `<div role="button" tabindex="0">`: it needs hand-written Enter/Space handling and loses form semantics. Use a native button.
- Adding a border through DaisyUI's `--border` theme variable: it changes every DaisyUI component at once (buttons, cards, badges, tabs), not just controls.
- Gating the A11Y-09 test on axe: axe has no SC 1.4.11 rule (stated in `nonTextContrast.ts` and the todo).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Contrast of a control edge | a new colour parser | `tests/tests/utils/nonTextContrast.ts` (`measureBorderContrast`, `measureBorderContrastInSchemes`, `NON_TEXT_CONTRAST_MINIMUM`) | Already canvas-composites `oklch()`/translucent colours, and has unit tests (`nonTextContrast.test.ts`) |
| An axe scan entry | a new `AxeBuilder` | `declareScans` (`contestantAxeScan.ts`), `declareEntryScans` (`entryAxeScan.ts`) | The wiring gate and parity rely on the one `assertAxeScan` |
| Holding the logout count still | sleeps or longer timers | `contestantLogoutButton.holdClockStill()` / `headerLogout.installClock()` | A count that ends signs out the **shared read-only** stored session |
| Reaching the answerless state | an `e2e/base` candidate | `setAnswers` / `setNominationState` in `fixtures/contestant/perm-unnominated-entities.ts` | Changing the base dataset shifts counts other specs assert (todo's own caution) |
| Enter/Space on a toggle | key handlers | native `<button type="button">` | Native activation, with the form-submit guard |

## Runtime State Inventory

Not a rename or migration phase, so this section is omitted, with one note: `localStorage` drafts written by a dirtied form in a scan live in the test's own browser context and are not written back to the stored session files. Nothing persists. [VERIFIED: tests/tests/utils/contestantDrafts.ts — drafts are `localStorage` keys]

## Scan coverage today and the gaps (A11Y-10)

**The family** [VERIFIED: tests/playwright.config.ts, specs]:
| Project | Spec | Session | What it scans |
|---|---|---|---|
| `a11y-smoke` | `specs/a11y/a11y-smoke.spec.ts` | none | home, elections, constituencies, privacy, questions, results, voter detail drawer (Tabs), results filter drawer (Expander per filter) |
| `contestant-a11y-scan` | `specs/a11y/contestant-a11y.spec.ts` | `STORAGE_STATE` + 4 swapped sessions | 17 surfaces × 2 themes (home, nominations, profile, questions with categories expanded, question, preview with Tabs, settings, nav menu, reset password, terms gate with Expander, entity selection, nav switch/reason, nothing-to-edit, set-password ×2, auth confirm). Also one non-scan test: terms checkbox border ≥ 3:1 |
| `contestant-entry-scan` | `specs/contestant/contestant-entry-scan.spec.ts` | empty | 18 signed-out entry states, including login/email and register on the **shaded** (`bg-base-300`) frame |
| perm specs | `perm-unnominated-entities`, `perm-organization-editing`, `perm-contestant-nominations/scans`, `perm-closed-project`, `admin-account-flows` | own | state-specific scans through the same helpers |

**Gaps this phase closes:**
1. **The unsaved-changes logout modal** on the profile and on a question page. Reach: open the page, wait for hydration (the profile fixture waits for `data-entity-loaded`), edit one field without saving, `installClock`/`holdClockStill`, press `header-logout` (`Banner.svelte:56`), wait for `role=dialog`, scan. Anchor: the dialog, or its text `common.logoutUnsavedChanges`. Marker: the header logout. Home: `contestant-a11y.spec.ts` under `STORAGE_STATE`. That candidate is complete, so the modal opens only because of the unsaved guard, which isolates this state. Never press its Log out, and keep the clock held: a sign-out would end the server session behind the read-only stored session that all other scans of the project load.
2. **The questions empty-state intro.** Entry `nominated-questions-empty` in `UNLOCKED_SCANS` of `perm-unnominated-entities.spec.ts`: `setNominationState(UNNOMINATED_CANDIDATE_EDITOR.grant, 'pending')`, `setAnswers(…, { requiredInfo: false, opinions: 'none' })`, `setContestantEditing('open')`, open questions, assert `contestant-questions-intro` and `contestant-questions-start`. The same steps as `nominated-home` (spec lines 853–877). Optionally a `nominated-questions-partial` entry (`opinions: 'allButLast'`, the `contestant-questions-progress` warning).
3. **The logout dialog over incomplete answers:** already scanned as `nominated-home-logout-dialog`. Update the "Known gaps" table in the `contestant-a11y.spec.ts` docblock: it still lists the questions intro and PreventNavigation as unscanned, and it says "every e2e/base candidate carries answers".
4. **The native confirm** (`window.confirm` from `PreventNavigation` on profile, question and nomination details): not scannable. Its behaviour is asserted by `contestant-profile` `leaveThroughMenu` and `save-and-leave.spec.ts`. Record this as a stated limit in the docblock, not as a zero.

**Deltas to record:** `contestant-a11y-scan` +4 scans, plus the Expander keyboard test if placed there. `perm-unnominated-entities` +2 (+2 with the partial state). `contestant-entry-scan` +N contrast tests. `a11y-smoke` +1 or +2 keyboard tests. No test removed. Title pins: the scan titles are `axe accessibility scan — <name>` and `… (dark)`.

## Test sites that change with the Expander refactor
| File:line | Today | Change to |
|---|---|---|
| `tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts:63-65, 142, 145` | `getByRole('checkbox').first()` `.check()` / `toBeChecked` | `getByRole('button', { name })` / `toHaveAttribute('aria-expanded','true')` (expand only when false) |
| `tests/tests/fixtures/voter/entityFilters.fixture.ts:185-188` | `row.getByRole('checkbox', { name: /expand or collapse/i })`, `isChecked()` | the row's disclosure button and its `aria-expanded`. **Careful:** filter rows contain option checkboxes. Select the disclosure button by `aria-expanded`, e.g. `row.locator('button[aria-expanded]').first()` |
| `tests/tests/fixtures/contestant/contestantTermsOfUsePage.fixture.ts:205` | `page.getByRole('checkbox', { name: /expand or collapse/i })` | `getByRole('button', { name: <consent title> })` |
| `tests/tests/fixtures/voter/questionInfo.fixture.ts:108` | `argumentsExpander.getByRole('checkbox').click()` | `getByRole('button')` |
| `tests/tests/specs/a11y/contestant-a11y.spec.ts:454-461` (`expandEveryCategory`) | checkbox `.check()` | button with an `aria-expanded` guard |
| `tests/tests/specs/a11y/a11y-smoke.spec.ts:153` | comment naming the checkbox | update the comment |
| `tests/tests/specs/voter/voter-journey.spec.ts:665`, `questionInfo.fixture.ts:81-89` | click on the wrapper testid `voter-questions-info-button` | still works if the click lands on the button (collapsed wrapper = button area). Verify. A comment at 665 describes the checkbox and must be updated |
| `contestant-journey.spec.ts:785-789` | via `getCategoryExpander().click()` | follows the fixture |

Tabs test sites (`getByRole('tab')`, `getByTestId('tab-1')`, `toHaveAccessibleName`) keep working if `role="tab"`, the test id and the label text stay on the button. `Tabs.svelte.test.ts` asserts the active tab through the `bg-base-100` class; switch it to `aria-selected`. `EntityDetails.svelte.test.ts` queries `[role="tab"]`, which is unchanged.

## Common Pitfalls

### Pitfall 1: The root focus reset steals focus from results tabs
**What goes wrong:** ArrowRight selects the next entity tab, `goto()` runs, `afterNavigate` focuses `<h1>`, and further arrows go nowhere.
**How to avoid:** the tablist carve-out in `focusNavigationTarget` (Pattern 2). Add a real-browser keyboard test in `a11y-smoke`: on results, focus the active tab, press ArrowRight, and assert the URL plural changed, the new tab `toBeFocused()` and it has `aria-selected="true"`. jsdom cannot reproduce this. **Warning sign:** the jsdom unit test passes and the E2E keyboard test fails.

### Pitfall 2: DaisyUI collapse hides the content
**What goes wrong:** after removing the checkbox while keeping `collapse-content`, the content is in the DOM and invisible (`content-visibility:hidden`). Playwright `toBeVisible` fails and the axe scans silently cover less.
**How to avoid:** drop the DaisyUI collapse classes entirely (Pattern 3).

### Pitfall 3: The dark-theme custom-variable block is dead
**What goes wrong:** a token put in `[data-theme='dark']` keeps its light value in dark mode. The A11Y-09 dark measurement would catch it, as a confusing failure.
**How to avoid:** derive from `--color-secondary`, or define under `@media (prefers-color-scheme: dark)`.

### Pitfall 4: The cascade layer decides whether the border shows
**What goes wrong:** DaisyUI 5 component rules live in `@layer utilities { @layer daisyui.l1.l2.l3 }`. A rule added in `@layer components` loses to them, and `.input`'s `border: var(--border) solid …` resets width to 0 on the `<input>` itself.
**How to avoid:** put the border on the app's row container (a plain `div`, not `.input`), or follow the `:where(.checkbox)` precedent in un-sublayered `@layer utilities` (see `app.css` comment). Measure the element that carries the border.

### Pitfall 5: Measuring the wrong element
**What goes wrong:** `measureBorderContrast(locator)` reads the **locator's own** top border against its ancestors' background. The test ids of `EmailField` etc. are on the `<input>`, whose border is 0, so the measurement returns 1.
**How to avoid:** measure the row. Either add a helper `measureBoundaryContrast(locator)` that walks from the control to the nearest self-or-ancestor with a non-zero border (unit-test it in `nonTextContrast.test.ts`, seen failing on a borderless fixture), or locate the row explicitly. Prefer the helper: it keeps the spec free of DOM-shape selectors.

### Pitfall 6: A logout count that ends signs out the shared session
**What goes wrong:** the TimedModal count (30 s) reaches `leave('loggedOutAutomatically')` during a slow scan. Supabase sign-out invalidates the refresh token behind `STORAGE_STATE`, and the scans after it hit the login page.
**How to avoid:** `holdClockStill()` before the press (the `nominated-home-logout-dialog` precedent). Never press the modal's Log out.

### Pitfall 7: The negative-control rule
Every new test must be seen red first: the keyboard tests against the old Tabs/Expander, the contrast test against the borderless row, the scan entries against a reach that fails by name, the focus carve-out against the old `focusNavigationTarget`. Plan the red run explicitly (stash the fix, or write the test first).

### Pitfall 8: Visual baselines
`tests/tests/specs/visual/__screenshots__/` holds `voter-results-*` and `contestant-preview-*`, both of which contain Tabs. The control border changes forms. `visual-regression` is opt-in (`PLAYWRIGHT_VISUAL`), not in the default run, but the baselines go stale. Regenerate them, or note it, deliberately.

## Code Examples

### Keyboard unit test (jsdom), following the `Tabs.svelte.test.ts` pattern
```ts
// Source: apps/frontend/src/lib/components/tabs/Tabs.svelte.test.ts (existing mount/flushSync pattern)
const tabs = render({});
tabs[0].focus();
tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
flushSync();
expect(document.activeElement).toBe(tabs[1]);
expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
expect(tabs.map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
// End → last, Home → first, ArrowLeft from first wraps to last.
```
jsdom does **not** synthesise a click from Enter/Space on a `<button>`. Prove Expander's Enter/Space activation in Playwright (`button.press('Enter')`, `press('Space')`). The unit test asserts the element is a `<button type="button">` with `aria-expanded` toggling on click.

### Contrast test (Playwright), following the existing terms-checkbox test
```ts
// Source: tests/tests/specs/a11y/contestant-a11y.spec.ts:477-493 (existing)
const ratios = await measureBorderContrastInSchemes(page, async () => {
  await loginEmailPage.open();               // shaded bg-base-300 frame
  return loginEmailPage.getEmailField();     // measured through the boundary helper (Pitfall 5)
});
for (const [scheme, ratio] of Object.entries(ratios))
  expect(ratio, `email field edge in ${scheme}`).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
```
Targets: the email and password fields (`/contestant/login/email`), the code field (`register/code/…`), the radios and fields on the register screen's white option blocks (`/contestant/register`). Home: `contestant-entry-scan` (signed out, shaded frames, an existing project). Also measure one profile field under a session (an unshaded page: row fill base-300 on base-100) in `contestant-a11y-scan`, so the criterion's "every form" claim is backed outside the entry screens too.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `PreventNavigation` DOM modal (147-era todo) | native `window.confirm` in `beforeNavigate` | before Phase 177 (todo update 2026-10-11) | That prompt cannot be scanned. The scannable surface is the logout modal's unsaved state |
| Checkbox boundary from `--border` | `app.css :where(.checkbox)` 2px base-content | Phase 178 | The precedent and the measuring helper for A11Y-09 |
| DaisyUI collapse + checkbox disclosure | button + `aria-expanded` | this phase | — |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | APG Tabs: roving tabindex, Left/Right wrap, Home/End, automatic activation acceptable, tabpanel `aria-labelledby`, `tabindex=0` on the panel | Pattern 1 | Low. Well-established pattern; the search excerpt agrees on activation modes and roving tabindex. Re-read w3.org/WAI/ARIA/apg/patterns/tabs/ when it is reachable |
| A2 | APG Disclosure: button with `aria-expanded`, optional `aria-controls`, Enter/Space | Pattern 3 | Low |
| A3 | Reading A11Y-10's "prevent-navigation modal" as the logout modal's unsaved-changes state | Scan coverage | Medium. If the operator meant the native confirm, the criterion cannot be met as written (axe cannot see a native dialog). Record the interpretation in the plan |
| A4 | `--color-secondary` as the edge colour is acceptable visually | Pattern 4 | Medium. A visible grey edge on every form in both apps. The todo said "decide with the operator", but the ROADMAP says Operator: none. The planner either takes this as Claude's discretion or adds a short checkpoint |
| A5 | Tailwind `border` on `Radio` resolves to 1px | Controls table | Low. The contrast test measures it anyway |

## Open Questions (RESOLVED)

1. **What "the prevent-navigation modal" means in A11Y-10.**
   - What we know: `PreventNavigation` raises `window.confirm`. Its only DOM-rendered sibling is the logout modal's unsaved-changes state, which consults the same guard registry (`navigationGuards.ts`).
   - Recommendation: scan the logout modal over a dirty profile and a dirty question (both themes), state the native confirm as an unscannable limit in the spec docblock and the plan, and close both 147 todos on that record.
   - RESOLVED: adopted as recommended (plan 200-04). The logout modal's unsaved-changes state is scanned over a dirty profile and a dirty question page in both themes; the native `window.confirm` on profile, question and nomination details is recorded as a stated limit in the `contestant-a11y.spec.ts` docblock beside its behaviour tests; both 147 todos close on that record.
2. **The boundary colour token** (A4). Recommendation: a `secondary`-derived edge. If the planner wants operator sign-off, one `checkpoint:human-verify` with before/after screenshots of login/email and the profile is enough.
   - RESOLVED: `--control-edge-color: var(--color-secondary)` under `:root`, 1px, applied through one un-sublayered `.vaa-control-edge` utility (plan 200-03). No checkpoint: the roadmap says Operator: none, so the visual sign-off is carried to Phase 206's manual sitting. Disabled and locked controls keep the edge (SC 1.4.11 exempts them, but one consistent shape is kept).
3. **Whether to fix the dead `[data-theme='dark']` block now.** Recommendation: file a todo unless the token work naturally moves the block. Changing `--line-color` in dark alters dividers app-wide, which is outside A11Y-09.
   - RESOLVED: not fixed here; plan 200-03 files `.planning/todos/pending/2026-11-28-dark-theme-custom-variables-never-apply.md`, and the new token is kept out of that block.
4. **Scope of todo #341 extras** (title snippet, edge-to-edge). Recommendation: include them, small, because Phase 205 consumes Expander. Otherwise split them out before closing the todo.
   - RESOLVED: included in plan 200-02 (`title: string | Snippet`, `edgeToEdge` on wrapper, button and content); no `headingLevel` prop, which the todo does not ask for. The todo closes with no remainder.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest | ✓ | v24.21.0 | — |
| Docker / Supabase CLI / `openvaa-stack-up` | E2E runs | ✓ (binaries present; Docker not started, by design) | — | run `openvaa-stack-up` before E2E |
| Playwright browsers | E2E | assumed installed by setup | — | `yarn playwright install` |

No missing blocking dependency. E2E gating: Phase 197 (PERF-05) must be green before the closing full run.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (jsdom) for components; Vitest for `tests/tests/utils`; Playwright + @axe-core/playwright 4.13 for E2E |
| Config files | `apps/frontend/vitest.config.ts`, `tests/vitest.config.ts`, `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run src/lib/components/tabs src/lib/components/expander src/lib/utils/focusNavigationTarget.test.ts` and `yarn test:unit:tests` (nonTextContrast) |
| Targeted E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` (one project per run) |
| Full suite command | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch` (phase close only, after 197 is green) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| A11Y-09 | control row edge ≥ 3:1 on shaded page, light and dark | E2E computed contrast | `--project contestant-entry-scan` | spec ✅, tests ❌ (new) |
| A11Y-09 | boundary helper finds the bordered ancestor | unit | `yarn test:unit:tests` (`tests/tests/utils/nonTextContrast.test.ts`) | ✅ file, ❌ case |
| A11Y-09 | profile field edge on unshaded page | E2E | `--project contestant-a11y-scan` | ❌ new test |
| A11Y-10 | unsaved-changes logout modal scanned (profile, question) × 2 themes | E2E axe | `--project contestant-a11y-scan` | ❌ new entries |
| A11Y-10 | questions empty-state intro scanned × 2 themes | E2E axe | `--project perm-unnominated-entities` | ❌ new entry |
| A11Y-11 | roles, aria-selected, roving tabindex, Arrow/Home/End | unit (jsdom) | vitest `Tabs.svelte.test.ts` | ✅ extend |
| A11Y-11 | focus stays on the tab after a navigation-driven switch | unit + E2E | vitest `focusNavigationTarget.test.ts`; `--project a11y-smoke` | ✅ extend / ❌ new |
| A11Y-11 | drawer tabs by keyboard (local state) | E2E | `--project a11y-smoke` (voter detail drawer) | ❌ new |
| A11Y-12 | button, aria-expanded toggles, aria-controls only while open | unit | vitest `Expander.svelte.test.ts` | ❌ Wave 0 |
| A11Y-12 | Enter and Space toggle in a real browser | E2E | `--project contestant-a11y-scan` (category expander) or `a11y-smoke` (filter drawer) | ❌ new |
| all | no axe regression on surfaces holding Tabs/Expander/controls | E2E axe | `a11y-smoke`, `contestant-a11y-scan`, `contestant-entry-scan` | ✅ |

**Targeted runs per plan:** the projects of the specs and fixtures above, plus every project whose tests drive Tabs or Expander through the changed fixtures: `voter-journey`, `voter-journey-mobile`, `voter-results-redraw`, `voter-alliance`, `voter-prefs-tracking`, `contestant-journey`, `contestant-entity-selection`, `perm-interactive-info`, `perm-org-matching`, `perm-show-feedback-survey`, `perm-disable-allow-open`, `perm-localisation-positive`, `perm-organization-editing`, `perm-hide-hero`, `perm-question-video`, `perm-answers-locked`, `perm-contestant-nominations`, and the project running `contestant-terms-tracking.spec.ts` (grep `testMatch` in `tests/playwright.config.ts`). The control-edge plan touches every form, so its targeted set is the form-bearing projects. Because of that breadth, the phase-closing full run carries most of the weight.

### Sampling Rate
- **Per task commit:** the component's vitest file, plus `yarn workspace @openvaa/frontend check` (typecheck) when types change.
- **Per plan:** the red run of each new test, then a green run, then one targeted green run per affected project.
- **Phase gate:** one full suite run, green, judged against the last full run with the summed deltas.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/components/expander/Expander.svelte.test.ts`: new.
- [ ] A boundary-measuring helper in `tests/tests/utils/nonTextContrast.ts`, with a test case.
- [ ] A tablist carve-out case in `apps/frontend/src/lib/utils/focusNavigationTarget.test.ts`.

## Security Domain

UI-only phase. No auth, session, crypto or data-handling change.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | indirectly (tests) | Scans must not sign out the shared stored session (Pitfall 6) |
| V4 Access Control | no | — |
| V5 Input Validation | no | Only styling and semantics of existing inputs change |
| V6 Cryptography | no | — |

No new attack surface. `{@html sanitizeHtml(...)}` inside Expander content (QuestionBasicInfo/ExtendedInfo) stays as it is; do not move the sanitisation.

## File Overlaps (wave planning)

| File | Touched by (this phase) | Other phases |
|---|---|---|
| `lib/components/tabs/*` | Tabs plan | Phase 205 consumes |
| `lib/dynamic-components/entityDetails/EntityDetails.svelte` | Tabs plan | Phase 199 FIX-09 changes link-list rendering in `EntityInfo` (a child, a different file). Low risk |
| `routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte` | Tabs plan | — (invariant: no tracked URL reads) |
| `lib/utils/focusNavigationTarget.ts` (+test) | Tabs plan | Phase 199 FIX-08 (nav drawer Escape / return focus) touches focus, but the nav menu is not this file. Check |
| `lib/components/expander/*` + 6 test sites | Expander plan | Phase 205 consumes |
| `app.css`, `lib/components/input/shared.ts`, `input/parts/MultipleTextPart.svelte`, `select/Select.svelte` | Control-edge plan | **Phase 199 FIX-07** (multiple-text at 320 px) edits `MultipleTextPart`. Name the ownership in both plans, or touch only the class string |
| `tests/tests/utils/nonTextContrast.ts` (+test), `specs/contestant/contestant-entry-scan.spec.ts` | Control-edge plan | — |
| `tests/tests/specs/a11y/contestant-a11y.spec.ts` | Expander plan (`expandEveryCategory`, keyboard test), Scan plan (new entries, docblock), Control-edge plan (if the profile contrast test is put here) | — |
| `tests/tests/specs/a11y/a11y-smoke.spec.ts` | Tabs plan (keyboard tests), Expander plan (comment at 153) | — |
| `tests/tests/specs/perm/perm-unnominated-entities.spec.ts` | Scan plan | Phase 201 (NOM-11) may add scans to perm nomination specs, not this file |

Recommended waves: **Wave 1** Tabs ∥ Expander ∥ Control edges. Each owns distinct lines of the two shared a11y specs: Tabs only in `a11y-smoke`, Expander in `contestant-a11y` `expandEveryCategory` plus the a11y-smoke comment, Control edges only in `contestant-entry-scan` (put the profile measurement in Wave 2). `use_worktrees: false`, so executors share one tree; sequence commits to those two files. **Wave 2** Scan coverage (A11Y-10) plus the profile-edge measurement plus the closing of todos plus the phase's full run.

## Sources

### Primary (HIGH confidence)
- Codebase reads: `Tabs.svelte`/`.type.ts`/test, `Expander.svelte`/`.type.ts`, consumers, `PreventNavigation.svelte`, `LogoutButton.svelte`, `focusNavigationTarget.ts`, root `+layout.svelte`, `app.css`, `input/shared.ts`, `Radio.svelte`, `Select.svelte`, `staticSettings.ts`, `contestant-a11y.spec.ts`, `a11y-smoke.spec.ts`, `perm-unnominated-entities.spec.ts`, fixtures listed above, `nonTextContrast.ts`, `playwright.config.ts`
- `node_modules/daisyui/components/{collapse,input,select,textarea,radio}.css` (5.7.46)
- `node_modules/axe-core/axe.js` 4.13.0, `aria-valid-attr-value` `preChecks['aria-controls']`
- Pending todos: `2026-10-16-178-control-edge-contrast-on-the-shaded-page.md`, `2026-08-27-147-prevent-navigation-modal-unscanned.md`, `2026-08-27-147-empty-answer-candidate-states-unscanned.md`, `2026-11-28-tabs-component-apg-keyboard-pattern.md`, `2026-11-28-expander-disclosure-pattern-refactor.md`

### Secondary (MEDIUM)
- [W3C APG Tabs Pattern](https://w3.org/WAI/ARIA/apg/patterns/tabs/): search excerpt only (manual vs automatic activation)
- [APG tabs automatic example](https://www.w3.org/WAI/ARIA/apg/example-index/tabs/tabs-automatic.html): search result, not fetched

### Tertiary (LOW)
- [Chrome modern web guidance: tabs](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/tabs): search summary says the tabs pattern should not be used for page navigation. Not fetched (host blocked). Here the results tabs switch an in-page list with a URL kept in sync, which is a tab interface, not site navigation.

Note: `www.w3.org` and `developer.chrome.com` must be allowed in the session's network settings to re-verify A1/A2 against the normative text.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Nothing new; versions read from `node_modules`.
- Architecture: HIGH for the codebase mechanics (focus reset, DaisyUI collapse, theme layering, scan helpers); MEDIUM for the APG specifics (A1, A2).
- Pitfalls: HIGH. Each is traced to a file and line, or to CSS read in this session.

**Research date:** 2026-11-28
**Valid until:** 2026-12-28 (stable domain; re-check if Phase 199 lands changes to `input/` or focus handling first)
