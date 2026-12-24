---
phase: 227
slug: small-ports-and-settings
status: draft
created: 2026-12-21
reviewed_by: none yet (no interactive user; decisions from 227-CONTEXT D-01..D-06 and 227-RESEARCH; choices left open there are marked **Recommendation**)
---

# Phase 227 — UI Design Contract

Scope: the visible parts of PORT-02..06. These are the few-candidates warning on the results and on both pickers, disabled empty elections on the election picker, "Question n/N" beside the category tag, pros and cons inside the basic question info, and range labels on the three ranking views. PORT-01 (distance metric) has no UI of its own: the same score elements show different numbers. The election tabs on the results drop empty elections; those tabs are not otherwise restyled.

Tokens are the existing Tailwind/DaisyUI theme (`apps/frontend/src/app.css` `@theme`, colours derived per project since Phase 217). This phase adds no colour, font, spacing, radius or duration token, and no new component file. Every component, class and token named below was checked in `apps/frontend/src` at d01c57c4f. Every new element renders only when its setting or data asks for it. A project that sets nothing gets byte-identical markup: no wrapper, no empty paragraph, no extra id.

## Design System

| Property | Value |
|----------|-------|
| Tool | none (SvelteKit + Tailwind 4 + DaisyUI 5; the shadcn gate does not apply) |
| Preset | not applicable |
| Component library | the project's own: `Warning` (`#lib/components/warning`), `ElectionSelector`, `ConstituencySelector`, `QuestionHeading` (`#lib/dynamic-components/questionHeading`), `CategoryTag`, `PreHeading`, `QuestionBasicInfo`, `Expander`, `QuestionArguments`, `RankingInput` / `RankingDisplay` / `RankingCompare` (`#lib/components/ranking`) |
| Icon library | `Icon name="warning"`, only through `Warning` (it renders the icon in its own leading `div`) |
| Font | `--font-base` (Inter stack), weights 400 and 700 only (Phase 217) |
| Shared classes reused | `small-label` (`text-secondary text-xs font-normal uppercase`, `app.css:383`), `small-info` (`text-secondary text-sm`, `app.css:390`) |

## 1. Few-candidates warning (PORT-02)

One look everywhere: the existing `Warning` component, which is a flex row holding `Icon name="warning"` and the text, drawn in `text-warning`, `gap-6`, `items-start`, with the text `text-left flex-grow`. The icon and the sentence together carry the meaning, so colour is never the only cue (WCAG 1.4.1). Each warning is one per-entity-type sentence; no entity noun is interpolated (research Pitfall 8). When candidates and parties both fall below their thresholds, there are two lines, candidate first.

The rule for showing a warning: `0 < count < threshold` for that entity type, the threshold is set, and `showIn` includes the place. With a count of 0 the existing no-nominations states speak instead.

### 1a. Results (`showIn` includes `'results'`)

| Property | Contract |
|----------|----------|
| Where | `results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte`, inside the panel `div {...panel}`, as a sibling **before** the existing `{#if activeEntityType \|\| drawerVisible}` block. It is not a wrapper around `{@render children()}` (node identity, `voter-results-redraw`). |
| Which | One line for the tab in view: `(activeElectionId, activeEntityType)` from `voterCtx.nominationCounts` (the shown count, after `entities.hideIfMissingAnswers`). Switching to a tab without a warning removes the line; the list below is not remounted. |
| Markup | `<Warning class="mb-lg" data-testid="voter-results-few-nominations-warning">{t(\`results.fewNominations.${activeEntityType}\`)}</Warning>` |
| Size | inherits body `text-md` (15 px, 400, 1.35). Full width of the panel (`max-w-xl`); wraps, never truncated. |
| Semantics | Static text inside the tab panel: no `role`, no `aria-live`. The voter reads it on entering the panel; a tab change is not announced (the tabs pattern already moves focus to the tab). |
| View transition | none. No `view-transition-name` on the warning or its parent (CLAUDE.md, modal-open invariant). |
| Drawer | Unaffected: the warning stays in the list panel under the drawer, which is a modal. |

### 1b. Election picker (`showIn` includes `'picker'`)

**Recommendation (research open question 1, RESOLVED):** on the election picker, warn only when the election's constituency is already known: in the constituency-first flow (`startFromConstituencyGroup`), or when the election has a `singleConstituency`. Otherwise the constituency picker shows the warning. An election's whole count is never compared with the threshold.

The warning is an option note below the election's name (see § 2 for the option row structure):

```
Warning  id="{groupName}-{electionId}-few-{entityType}"  class="pl-32 text-sm"
         data-testid="election-selector-option-few-warning"
  "Only a few candidates are standing."
```

- `text-sm` (13 px, 400), matching the other option note, so that the name stays the row's strongest text.
- The checkbox's `aria-describedby` lists this id (§ 2), so it is read when the checkbox receives focus.
- No `role`: the picker's notes are there when the page loads; nothing appears after a choice.

### 1c. Constituency picker (`showIn` includes `'picker'`)

The selector is a `Select` (a native `<select>` or the autocomplete combobox), whose options cannot carry an icon or a second line. The warnings therefore go **below** `ConstituencySelector`:

```
div  role="status"  class="mt-lg grid gap-sm"  data-testid="voter-constituencies-few-nominations"
  {#each warned as { election, constituency, entityType }}
    Warning  data-testid="voter-constituencies-few-nominations-warning"
      t(`constituencies.fewNominations.${entityType}`, { election: election.name, constituency: constituency.name })
  {/each}
```

- The container is rendered whenever `showIn` includes `'picker'` and a threshold is set, even while it is empty. A status region that already exists announces the text inserted into it after a pick. A region inserted together with its text is not reliably announced (WCAG 4.1.3).
- The container is not rendered at all when the warning is off (no empty `role="status"` for a project that sets nothing).
- There is one line per (election, entity type) that is "few" for the constituency chosen for that election (from `selected`), in the order of `elections`, candidate before organization. Changing the pick replaces the lines in place.
- It is placed above `primaryActions`, so the Continue reason and its own `role="status"` paragraph stay where they are.

## 2. Empty elections on the election picker (PORT-03)

The behaviour comes from D-03 and research Pattern 3: an election that is listed and has zero nominations is shown disabled. When exactly one election is selectable, the picker is skipped by the load and the voter never sees this state. When every election is empty, nothing is disabled (today's behaviour).

### Option row

`ElectionSelector` gains `disabledIds?: Array<Id>` and per-election notes. **Recommendation** for the prop shape: `optionNotes?: { [electionId: Id]: { unavailable?: string; warnings?: Array<string> } }`. Each option becomes:

```
div  class="grid gap-xs"  data-testid="election-selector-option-row"
  label  class="label gap-sm justify-start !p-0 {disabled ? 'cursor-default' : 'cursor-pointer'}"
         data-testid="election-selector-option-label"
    input type="checkbox" class="checkbox" value={id}
          disabled={disabled || selectableCount === 1}
          aria-describedby={noteIds or undefined}
          data-testid="election-selector-option"
    span  class={disabled ? 'text-secondary' : undefined}   {name}
  {#if unavailable}
    p  id="{groupName}-{id}-unavailable"  class="small-info pl-32"
       data-testid="election-selector-option-unavailable"      "No candidates yet"
  {/if}
  {#each warnings}  Warning (§ 1b)  {/each}
```

| Property | Contract |
|----------|----------|
| Notes outside the label | The note and the warning are siblings of the `<label>`, **not inside it**. Text inside a `<label>` joins the checkbox's accessible name, and the name must stay the election's name alone. |
| Indent | `pl-32` (32 px) = the DaisyUI checkbox (24 px) + `gap-sm` (8 px), so each note starts under the name, not under the box. |
| Non-colour cue | Three cues besides colour: the native disabled state (announced as "dimmed"/"unavailable"), the visible sentence "No candidates yet", and the default cursor. The name turns `text-secondary` as a secondary cue only. No strike-through, no opacity on the text. |
| Order | Elections stay in data order; a disabled one is not moved to the end. |
| Selection | A disabled election is never in `selected`: the page's default (`elections/+page.svelte:50-52`) takes the selectable elections only. The single-option auto-select `$effect` and the `pointer-events-none`/`disabled` single-option rule count **selectable** options, not `elections.length`. |
| Ingress | `dynamic.elections.ingress.singleElection` vs `.multipleElections` is chosen on the selectable count. |
| `aria-describedby` | The checkbox lists the unavailable note's id and the id of each few-warning, space-joined, or no attribute when there are none. A disabled checkbox is not in the tab order. Its note is still reached in reading order (the browse cursor) and through the described-by relation, and it is visible to everyone. |
| Disabled press on Continue | Unchanged: `onDisabledPress` already queries `input:not([disabled])`, so focus goes to the first selectable election. |
| Contrast | `small-info` is `text-secondary` on `base-100`: #666666 on #ffffff, 5.7:1 (light); #8c8c8c on #000000, 6.9:1 (dark). The text passes 1.4.3. The disabled native checkbox is exempt from 1.4.3 and 1.4.11. |
| Results tabs | An empty election gets no results tab and no accordion option. With one election left, the tabs are not rendered, as for a single election today. No other change to the tabs. |

The unavailable note uses `results.sections`: `elections.noNominations.candidate` when the sections include `candidate`, else `elections.noNominations.organization`.

## 3. Question number n/N beside the category tag (PORT-04)

| State | `PreHeading` content (unchanged order: election tags, then the following) |
|-------|---------------------|
| Tags off (any `showQuestionNumber`) | unchanged: `Question` + `<span class="text-secondary">{n}/{N}</span>` |
| Tags on, `showQuestionNumber: false` | unchanged: `CategoryTag` with suffix `{i}/{k}` (index within the category) |
| Tags on, `showQuestionNumber: true` | `CategoryTag` with `suffix={undefined}`, then the same `Question {n}/{N}` markup as the untagged form |

- Reuse the existing markup exactly; do not restyle it. It is wrapped in one `<span data-testid="question-heading-number">` in both branches that show it, so that the tests can find it. The wrapper carries no class, so the rendering does not change.
- The layout is `PreHeading`'s existing `gap-sm flex flex-row flex-wrap items-center justify-center`. At 320 px a long category name pushes the number to its own centred line; nothing is truncated.
- Screen readers read "Question 3/20", as they do on the untagged heading today. No `sr-only` text is added: **Recommendation**, keep the two forms identical rather than improve one.
- `QuestionHeading` is shared, so the Contestant App's question pages follow the setting, as they follow `showCategoryTags`. This is documented, not styled differently.
- No new copy key: `common.question` is reused.

## 4. Pros and cons in the basic info (PORT-05)

| Property | Contract |
|----------|----------|
| Where | Inside `QuestionBasicInfo`'s `Expander` (variant `read-more`, title `common.readMore`, collapsed by default), **after** the sanitized info HTML. |
| Markup | `{#key question.id}<QuestionArguments {question} class="mt-lg" data-testid="question-basic-info-arguments" />{/key}`, only when the optional `question` prop is given. `QuestionArguments` renders nothing for a question without arguments. |
| Look | `QuestionArguments` unchanged: `grid gap-lg`, two columns when there are exactly two groups, pros before cons; each group has an `h5 font-bold` title ("For", "Against", "For {option}") and a list. Nothing restyled for this placement. |
| Spacing | `mt-lg` (20 px) between the info text and the arguments; with no info text, it is the gap below the expander title. |
| No info text | With arguments but no info, the voter layout still renders the expander (`{:else if info \|\| (showArgs && hasArguments(question))}`). Its title stays "Read more". |
| Exclusivity | When `interactiveInfo` shows the extended-info button, the basic info is not rendered, so a page never shows the arguments twice. The dialog keeps its arguments as now. |
| Scope | Voter question page only. The Contestant App call site does not pass `question`, so its markup does not change. |
| Headings | The `h5` titles are the dialog's existing outline; they are kept for consistency. They sit inside a collapsed region below the page `h1`. |
| Focus | The `Expander` title keeps its `focus-visible` ring. The arguments are text only, with no new focusable element. |

## 5. Range labels on ranking questions (PORT-06)

`rangeLabels?: { top?: string; bottom?: string }` (already localized by the provider) on `RankingInput`, `RankingDisplay` and `RankingCompare`. It is threaded from `getCustomData(question).rangeLabels` by `OpinionQuestionInput` (answer and display modes) and `InfoAnswer` (non-tag ranking). Each label renders only when given and non-blank, as plain text (`{label}`, never `{@html}`). Without it, the markup does not change.

| Property | Contract |
|----------|----------|
| Style | `class="small-label"` (`text-xs` 11.5 px, weight 400, uppercase, `text-secondary`). This is the style of the pool label "Not yet ranked" and of the count sentence in the same component. |
| Alignment | `text-start`, at the list's start edge (the rank-number column). Only logical utilities are used (`text-start`, no `left`/`right`), so a right-to-left locale would mirror correctly. RTL is not tested, because no RTL locale ships. |
| Dark mode | No `dark:` variant: `text-secondary` is a theme variable (#666666 light, #8c8c8c dark; AA on `base-100` in both). |
| Wrapping | `wrap-anywhere`; a long label wraps, and is never truncated. |

### RankingInput (answer mode)

```
div role="group" aria-describedby={groupDescription}
  p  id="{baseId}-range-top"     class="small-label mb-sm wrap-anywhere"  data-testid="ranking-range-top"     {top}
  div.relative.min-h-48 (drop zone: ranked ol, or the empty hint)          ← unchanged
  p  id="{baseId}-range-bottom"  class="small-label mt-sm wrap-anywhere"  data-testid="ranking-range-bottom"  {bottom}
  Start over / pool / cap / count                                            ← unchanged
```

- The labels sit **outside** the drop zone, so they are never drop targets and the drop cue's `-top-6`/`-bottom-6` positions are unchanged.
- Both labels show while the ranking is empty (around the empty hint), so the layout does not jump on the first add.
- `groupDescription` becomes `joinIds(ariaDescribedBy, describedBy, topId, bottomId, countId, capId…)`: on entering the group, the voter hears the two ends of the scale before the count sentence. Pool-row descriptions are unchanged (the count only).
- In `locked` mode the labels are passed on to `RankingDisplay`, so they render once and not twice.

### RankingDisplay (read-only)

```
div
  p  class="small-label mb-sm wrap-anywhere"  data-testid="ranking-display-range-top"     {top}
  ol role="list" …                                                                          ← unchanged
  p  class="small-label mt-sm wrap-anywhere"  data-testid="ranking-display-range-bottom"  {bottom}
  p  ranking-display-unranked (mt-md)                                                       ← unchanged, after the bottom label
```

The labels need no ids: they are read in document order around the list. When `OpinionQuestionInput` shows its "Your answer" / other-label heading, it stays above the top label.

### RankingCompare (table, the drawer's opinions tab)

**Recommendation:** label rows inside the `<tbody>`, because a paragraph cannot sit between table rows and the unranked row must stay last:

```
tbody
  tr  data-testid="ranking-compare-range-top"     td colspan="3" class="small-label wrap-anywhere"  {top}
  …ranked rows…                                                                       ← unchanged
  tr  data-testid="ranking-compare-range-bottom"  td colspan="3" class="small-label wrap-anywhere"  {bottom}
  tr  ranking-compare-unranked                                                         ← unchanged, last
```

- The cell spans all three columns and starts at the rank column's edge, the same alignment as in the other two views. The table's `border-spacing-y-8` gives the 8 px gap; no extra padding is needed.
- Screen readers read a one-cell row with the label, in order between the column headers and the first rank. The visually hidden caption and the headers are unchanged.

### Contestant App

The Contestant App renders the same components through `OpinionQuestionInput`, so candidates see the same labels while answering. This is documented, not styled differently.

## Spacing

All values are existing `--spacing-*` tokens. Nothing new; nothing off the scale.

| Token | Value | Usage |
|-------|-------|-------|
| `xs` | 4 px | gap between an election option's label and its notes (`grid gap-xs`) |
| `6` | 6 px | icon-to-text gap inside `Warning` (the component's own `gap-6`) |
| `sm` | 8 px | gap between constituency-picker warning lines; range label to list (`mb-sm` / `mt-sm`); `PreHeading` item gap (existing); the label-to-name gap in an option (existing) |
| `32` | 32 px | option-note indent `pl-32` (24 px checkbox + 8 px gap) |
| `lg` | 20 px | results warning to the list (`mb-lg`); constituency selector to its warnings (`mt-lg`); info text to the arguments in the basic info (`mt-lg`) |

Exceptions: none. The `Warning` icon keeps the size set by `Icon`, and no touch target is added (every new element is non-interactive).

## Typography

| Role | Class | Size | Weight | Line height |
|------|-------|------|--------|-------------|
| Results warning | inherited body (`text-md`) | 15 px | 400 | 1.35 |
| Picker warnings (constituency picker) | inherited body (`text-md`) | 15 px | 400 | 1.35 |
| Election option notes (unavailable, few-warning) | `small-info` / `text-sm` | 13 px | 400 | 1.35 |
| Range labels | `small-label` (`text-xs`, uppercase) | 11.5 px | 400 | 1.21 |
| "Question n/N" | existing `PreHeading` text | unchanged | unchanged | unchanged |
| Argument group titles | existing `h5 font-bold` | unchanged | 700 | unchanged |

Three sizes are introduced into new places (11.5, 13 and 15 px) and two weights (400, 700), all existing tokens. The constituency-picker warnings are `text-md` because they stand alone below the selector. The election-picker warning is `text-sm` because it is a sub-line of an option.

## Color

Theme variables only, so both colour schemes come from the same classes with no `dark:` variants.

| Role | Variable | Usage |
|------|----------|-------|
| Dominant (60%) | `base-100` | the page behind every new element; no new background |
| Secondary (30%) | `base-200` / `base-300` | unchanged ranking cards and tags; nothing new uses them |
| Accent (10%) | `primary` | reserved for the existing `Expander` "Read more" title and the existing ranking drop cue; no new element uses `primary` |
| Warning | `warning` | the few-candidates `Warning` lines only (icon and text): #a82525 on #ffffff (light, about 7.4:1), #e16060 on #000000 (dark, about 6.2:1) |
| Muted text | `secondary` | range labels, the unavailable note, the disabled election's name, and the existing "n/N" span |
| Destructive | none | no destructive action in this phase |

`text-error` stays reserved for the existing no-nominations state (`voter-results-no-nominations-warning`). The few-candidates line is a caution, not an error, so it uses `warning`.

## Focus, keyboard and screen readers

| Element | Contract |
|---------|----------|
| Results warning | not focusable; static text in the tab panel, read in order before the list |
| Election option, disabled | the native `disabled` checkbox is out of the tab order and announced as unavailable; the note is linked by `aria-describedby` and visible; Tab moves between the selectable options only |
| Election option, few | the focusable checkbox's description includes the warning sentence |
| Constituency warnings | announced politely after a pick through the pre-rendered `role="status"` container; never `role="alert"` |
| Question number | text inside `PreHeading`; focus-on-navigation still lands on the `h1` (`data-focus-on-nav`) |
| Basic-info arguments | inside the `Expander` region; the toggle keeps `aria-expanded` and its focus ring; no new focus stop |
| Range labels | not focusable; part of the ranking group's description in answer mode, in reading order in display, a table row in compare; the existing assertive live region is unchanged (labels are not announced on each move) |
| Reduced motion | nothing new animates |

## Copywriting (en; all seven catalogues `en fi sv da et fr lb` get translations at execution; `fr`/`lb`/`et`/`da` flagged for native review)

| Key | File | en |
|-----|------|----|
| `results.fewNominations.candidate` | `results.json` | Only a few candidates are included in these results. Read them with caution: they may not give a full picture of everyone standing in this election. |
| `results.fewNominations.organization` | `results.json` | Only a few parties are included in these results. Read them with caution: they may not give a full picture of everyone standing in this election. |
| `elections.fewNominations.candidate` | `elections.json` | Only a few candidates are standing. |
| `elections.fewNominations.organization` | `elections.json` | Only a few parties are standing. |
| `elections.noNominations.candidate` | `elections.json` | No candidates yet |
| `elections.noNominations.organization` | `elections.json` | No parties yet |
| `constituencies.fewNominations.candidate` | `constituencies.json` | {election}: only a few candidates are standing in {constituency}. |
| `constituencies.fewNominations.organization` | `constituencies.json` | {election}: only a few parties are standing in {constituency}. |

- The results copy follows DUF's warning ("The results should therefore be interpreted with caution…"). It says "included in these results" because the count there is the shown list, after `hideIfMissingAnswers`. The picker copy says "standing" because its counts are published nominations. The publishers' docs note this one-line divergence.
- The sentences carry no number, so there is no plural form and no mismatch between the published and the shown count.
- "parties" follows `common.organization.plural` in `en`.
- `{election}` and `{constituency}` are entity names, passed as text (no `{@html}`).
- After editing, run `paraglide:compile` and `generate:translation-key-type`.
- Range labels come from the question's `customData`, not the catalogues. Seed example (en): top "Most important", bottom "Least important".
- No new primary CTA (Continue is unchanged), no error state, no destructive action.

## Test ids

Fixed in the components. Under the standing test rule, `tests/tests/utils/testIds.ts` is not changed in this phase except where the rewritten `perm-missing-nominations` spec needs a key. That spec registers `electionSelectorOptionUnavailable` under the voter elections keys.

| Value | Element |
|-------|---------|
| `voter-results-few-nominations-warning` | the results warning line |
| `election-selector-option-row` | each election option's wrapper |
| `election-selector-option-unavailable` | the "No candidates yet" note |
| `election-selector-option-few-warning` | an election option's few-candidates line |
| `voter-constituencies-few-nominations` | the constituency picker's status container |
| `voter-constituencies-few-nominations-warning` | each line in it |
| `question-heading-number` | the "Question n/N" span |
| `question-basic-info-arguments` | `QuestionArguments` inside the basic info |
| `ranking-range-top` / `ranking-range-bottom` | `RankingInput` labels |
| `ranking-display-range-top` / `ranking-display-range-bottom` | `RankingDisplay` labels |
| `ranking-compare-range-top` / `ranking-compare-range-bottom` | `RankingCompare` label rows |

## Accessibility (WCAG 2.1 AA)

- 1.4.1 Use of colour: the warnings are icon plus text. A disabled election has native state plus a visible sentence. Range labels are text.
- 1.3.1 / 4.1.2: notes sit outside the `<label>` and are linked by `aria-describedby`. The ranking group's description includes the labels. The label rows in the table are real cells.
- 4.1.3 Status messages: only the constituency picker's warnings appear after a user action, so only they are announced (polite, through a pre-rendered container). The results warning and the election-picker notes are present on load.
- 1.4.3 Contrast: `text-warning` and `text-secondary` on `base-100` pass AA in both shipped schemes, and Phase 217 guarantees this for derived themes.
- 1.4.10 Reflow: every new element wraps at 320 px. Nothing is truncated or scrolls horizontally (the `PreHeading` flex-wraps, labels use `wrap-anywhere`, notes are block text).
- 2.4.7 Focus visible: no new focusable element. Existing rings are unchanged.
- Axe in component tests: `ElectionSelector` with a disabled option and with a few-warning; `QuestionBasicInfo` with arguments; each ranking view with and without labels; `QuestionHeading` in the four tag × setting cases. E2E axe on `/elections` (rewritten `perm-missing-nominations`) and on the results and constituency picker with the warning (throwaway).

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| none (no shadcn, no third-party registry) | — | not applicable |

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending
