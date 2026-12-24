---
phase: 226
slug: live-top-results
status: draft
created: 2026-12-20
reviewed_by: none yet (no interactive user; decisions from 226-CONTEXT D-01..D-04, A1-A5 and 226-RESEARCH)
---

# Phase 226 — UI Design Contract

Scope: the `ResultsPreview` strip in the voter question flow, its chips, its placeholder and empty text, and the unrouted entity drawer a chip opens. Nothing else on the question page, the results page or the drawer's content changes. Tokens are the existing Tailwind/DaisyUI theme (`apps/frontend/src/app.css` `@theme`, colours derived per project since Phase 217); no new colours, fonts, spacing, radius or duration tokens. Every component, utility, token and helper named below was checked in `apps/frontend/src` at 44ebb49f2.

## Design System

| Property | Value |
|----------|-------|
| Tool | none (SvelteKit + Tailwind 4 + DaisyUI 5; the shadcn gate does not apply) |
| Preset | not applicable |
| Component library | the project's own: `Avatar` (`#lib/components/avatar`), `MatchScore` (`#lib/components/matchScore`), `Icon` (`#lib/components/icon`), `drawerHost` via `openEntityDrawer` (`#lib/dynamic-components/entityDetails`) |
| Icon library | `Icon` names `expand` / `collapse` (`icons.ts`), `aria-hidden` by default |
| Font | `--font-base` (Inter stack), weights 400 and 700 only (Phase 217) |

## Placement

| Property | Contract |
|----------|----------|
| Where | `routes/(voters)/(located)/questions/+layout.svelte`, passed to `MainContent` as its `note` snippet, so it renders first in `main-content`, above the hero and the question heading, on every question page including video questions. Not in `hero` (hidden on video questions). Not on the questions intro or category intro pages (they render through `children`, not this `MainContent`). |
| Off | When `resolveResultsPreview(...)` returns `undefined`, the layout passes `note={undefined}`: no wrapper, no DOM, no `gap-y-lg` slot. The snippet is declared at the layout's top level and passed conditionally, never rendered empty. |
| Note wrapper | `noteRole="none"` (the strip is not a `role="note"`), `noteClass="w-full max-w-xl"` (replaces the default `text-secondary text-center max-w-xl`). |
| View transition | One name on the strip's root: `style="view-transition-name: results-preview"`. No name on the toggle, the panel, the list or any chip. Nested inside `main-content`, which is allowed; `html.vt-no-names *` strips it while a dialog is open. |
| Persistence | The strip is outside every `{#key}` in the layout and stays mounted across question-to-question navigation, so its open state and the chips' DOM survive (the flip animates re-ranks, not remounts). |

## Structure and semantics

```
div.results-preview            data-testid="voter-questions-preview"   style="view-transition-name: results-preview"
  button (disclosure toggle)   data-testid="voter-questions-preview-toggle"  id={toggleId}
                               type="button" aria-expanded={open} aria-controls={open ? panelId : undefined}
    span  "Your top matches so far"
    Icon  name={open ? 'collapse' : 'expand'}
  {#if open}
  section (region)             data-testid="voter-questions-preview-panel"  id={panelId} aria-labelledby={toggleId}
    p  placeholder | empty     (one of the two, or the list)
    ol (the chips)             data-testid="voter-questions-preview-list"
      li (keyed, animate:flip) data-testid="voter-questions-preview-item"
        button (chip)          data-testid="voter-questions-preview-chip"  type="button" aria-label={chipLabel}
          span  rank           aria-hidden="true"
          Avatar size="sm"     aria-hidden="true"
          span  name           aria-hidden="true"
          MatchScore           aria-hidden="true", only when contents includes 'score'
  {/if}
```

- Chip markup (decided at planning, see 226-04): `Avatar` renders a `<figure>` and `MatchScore` a `<div>`, which a `<button>` may not contain. The chip is therefore a stretched button: the `li` holds the aria-hidden rank, `Avatar` and `MatchScore` and a `button` holding only the name `span`, whose `::after` covers the row; the `li` draws the hover background and the focus ring (`has-[:focus-visible]:…`). Accessible name, test ids, sizes and order are as below.
- The disclosure follows `Expander`'s ARIA exactly (native `button type="button"`, `aria-expanded`, `aria-controls` only while open, panel not rendered while closed), but it is written in `ResultsPreview` itself because its open state is derived (below), not owned. Enter and Space toggle natively.
- The panel is a `<section>` named by the toggle (`aria-labelledby`), so assistive technology lists it as the region "Your top matches so far". No heading element: an `h2` above the page's `h1` would break heading order.
- **No `aria-live`, `role="status"`, `role="alert"` or `aria-busy` anywhere in the strip.** A re-rank or a score change is never announced; the voter reads it by moving to it. The route announcer already announces each new question.
- `ol` overrides the base `ol` style (`pl-lg list-outside list-decimal`) with `list-none p-0 m-0`; the rank is drawn as text so it is identical in every locale and theme.
- Chip text is Svelte text interpolation only, never `{@html}`.

## Open state

| Input | Value |
|-------|-------|
| `choice` | `sessionStorageState<boolean \| null>('voterContext-resultsPreviewOpen', null)` in the voter context (A2; the key follows the voter context's sessionStorage casing, decided at planning), read as `voterCtx.resultsPreviewOpen`. Set to `!open` by the toggle through `voterCtx.setResultsPreviewOpen`. Cleared by `resetVoterData` (start over; research open question 1, recommended). |
| `reachedAtQuestionStart` | `answeredCount >= threshold`, evaluated when the strip mounts and again on each `question.id` change, not on each answer (the latch, research § 6). |
| `open` | `choice.current ?? (initiallyOpen && reachedAtQuestionStart)`. |

| State | When | What shows |
|-------|------|-----------|
| Off | setting absent, `enabled: false`, or a bad stored value | nothing (see Placement) |
| Closed | `open` false | the toggle only, `aria-expanded="false"`; matches are not read (no cell computed) |
| Open, before threshold | `open` true and `answeredCount < threshold` | the toggle and the panel holding the placeholder paragraph instead of the list |
| Open, with chips | `open` true, threshold met, the cell has ≥ 1 `Match` | the toggle and the list of `min(numResults, matches)` chips |
| Open, fewer than `numResults` | as above with fewer matches than `numResults` | only the chips there are; no filler, no message |
| Open, empty | `open` true, threshold met, the cell has no `Match` (no nominations in the voter's constituency, or `organizationMatching: 'none'` for organizations) | the panel holding the empty paragraph |
| Auto-open latched | `initiallyOpen: true`, `choice` null, the threshold was met by an answer on the current question | stays closed on this question (nothing moves under the pointer during the `DELAY.md` before auto-advance); opens as the next question appears, inside that navigation's view transition |
| Voter closed it | `choice` false | stays closed for the session, at and after the threshold |
| Voter opened it early | `choice` true before the threshold | placeholder now; the list replaces it in place on the answer that meets the threshold (manual opens are immediate, no latch) |
| `initiallyOpen: false` | `choice` null | closed on every question; never opens by itself |
| Fell below threshold | an answer deleted while open | the placeholder replaces the list immediately; with `choice` null the strip closes at the next question change |

`threshold` = the resolver's `minAnswers` (`max(minAnswers ?? matching.minimumAnswers, matching.minimumAnswers)`). `answeredCount` counts the voter's answers over the same opinion questions as the cell's count gate. Placeholder `n` = `max(1, threshold - answeredCount)`.

## Chips

| Property | Contract |
|----------|----------|
| Source | `voterCtx.getMatches(election.id, entityType)` read inside `$derived.by` while open (A5; never destructured), election = `voterCtx.currentResultsElection ?? voterCtx.selectedElections[0]` (A3), filtered to `Match`es, the first `numResults` after `compareMaybeWrappedEntities(voterCtx.locale)` so ties order as on `/results`. |
| Key | `{#each top as match, i (unwrapEntity(match).nomination?.id ?? unwrapEntity(match).entity.id)}` |
| Motion | `animate:flip={{ duration: prefersReducedMotion() ? 0 : DELAY.sm }}` on the `li` (the keyed each's direct child). No enter/exit transitions, no transition on panel open/close, no colour transition on hover. Under reduced motion nothing animates. |
| Rank | `i + 1`, rendered with `t('questions.resultsPreview.rank', { rank })` ("1."), `text-sm font-bold text-base-content`, fixed width `w-24 shrink-0 text-center`. |
| Avatar | `<Avatar entity={match} size="sm" aria-hidden="true" />` (44×44 px, `size-touch`; image with `rounded-md`, else initials on the entity colour or `bg-base-300`). Hidden because the image's `alt` would repeat the name. |
| Name | `unwrapEntity(match).entity.name`, `text-md font-normal text-base-content`, `min-w-0 grow break-words text-left`. Wraps; never truncated. |
| Score | Only when `contents` includes `'score'`: `<MatchScore score={match.score} showLabel={false} class="shrink-0" aria-hidden="true" />` (`text-lg font-bold`, renders `t('components.matchScore.score')`, e.g. "82%"). With `contents: []` no score element is rendered anywhere in the chip, and the label has no score. |
| Accessible name | `aria-label` on the chip button. With score: `t('questions.resultsPreview.chipLabelWithScore', { rank, name, score: t('components.matchScore.score', { score: match.score }) })` → "1. Jane Doe, 82% match". Without: `t('questions.resultsPreview.chipLabel', { rank, name })` → "1. Jane Doe". The label contains every visible string of the chip in reading order (WCAG 2.5.3). Never a `title`/tooltip-only name. |
| Action | Click, Enter or Space sets the layout's `previewEntity = match`; `openEntityDrawer(() => previewEntity, () => (previewEntity = undefined), { testId: 'voter-questions-preview-drawer', excludeTabs: ['children'] })`. The URL does not change; no `goto`; no tracking event. |

## Drawer (unrouted)

| Property | Contract |
|----------|----------|
| Host | The voter app's existing `DrawerHost`, content `EntityDetails` for the clicked entity, title the entity's name (unchanged from the results drawer). |
| Tabs | All of `EntityDetails`' tabs except `children` (its child cards link to the routed results drawer and would leave the question flow). |
| Close | Escape, the drawer's close button, the backdrop. Not browser Back (no history entry). Focus returns to the chip that opened it (the native `<dialog>` focus restoration on `close()`, which `DrawerHost` uses; the throwaway E2E asserts it, and the layout refocuses the chip itself only if it does not hold). |
| Question change | `previewEntity` is cleared in `beforeNavigate`, so the drawer is closed before `onNavigate` starts the question-to-question view transition. While it is open the modal makes the question actions inert. |
| Test id | `voter-questions-preview-drawer` (the results drawer keeps `voter-results-drawer`). |

## Layout

| Viewport | Contract |
|----------|----------|
| 320 px | The strip spans the content width (320 − 2 × `safelgl/safelgr` 20 px = 280 px). Toggle `w-full`. List one column, `flex flex-col gap-xs`, each chip `w-full`. Chip row: rank 24 px + `gap-sm` + avatar 44 px + `gap-sm` + name (grows, wraps) + `gap-sm` + score (`min-w-[3.125rem]`, 50 px). Name width at 320 px is about 130 px; a long name wraps to two or more lines and the chip grows taller. No horizontal scroll and no overflow at 320 px (WCAG 1.4.10). |
| ≥ 640 px (`sm`) | The strip stays `w-full max-w-xl` (576 px) and centred by `main-content`; the list is `sm:mx-auto sm:max-w-md` (448 px), still one column. The toggle stays `w-full` of the strip with its label and icon centred. |
| Height | Closed: one 44 px row. Open with 3 chips (default `numResults`): 44 + `gap-xs` 4 + 3 × 52 + 2 × 4 ≈ 212 px. Gap to the hero/heading below is `main-content`'s `gap-y-lg` (20 px). |

## Spacing

All values are existing `--spacing-*` tokens (multiples of 4 px except where the theme defines otherwise).

| Token | Value | Usage |
|-------|-------|-------|
| `xs` | 4 px | gap between toggle and panel (`mt-xs` on the panel), gap between chips, chip vertical padding (`py-xs`) |
| `sm` | 8 px | gap inside a chip between rank, avatar, name and score; chip left padding (`pl-sm`); gap between toggle label and icon |
| `md` | 10 px | chip right padding (`pr-md`), toggle horizontal padding (`px-md`) |
| `lg` | 20 px | the strip's gap to the content below (from `MainContent`'s `gap-y-lg`; not set by the strip) |
| `touch` | 44 px | `min-h-touch` on the toggle and on every chip; `Avatar size="sm"` is `size-touch` |

## Typography

| Role | Token | Size | Weight | Line height |
|------|-------|------|--------|-------------|
| Toggle label | `text-md font-bold` | 15 px | 700 | 1.35 |
| Chip name, placeholder, empty text | `text-md font-normal` | 15 px | 400 | 1.35 |
| Chip rank | `text-sm font-bold` | 13 px | 700 | 1.35 |
| Chip score (`MatchScore`) | `text-lg font-bold` (inside the component) | 17 px | 700 | 1.21 |

Three sizes (13, 15, 17 px), two weights (400, 700). Placeholder and empty text are `text-md`, not `small-info`, so they read as the panel's content.

## Color

Theme variables only; both colour schemes come from the same classes (`dark:` variants are not needed because every class below names a theme variable).

| Role | Variable | Usage |
|------|----------|-------|
| Dominant (60%) | `base-100` | the page behind the strip; the strip itself has no background |
| Secondary (30%) | `base-200` | chip background (`bg-base-200`); `hover:bg-base-300` on chip hover |
| Accent (10%) | `primary` | reserved for the toggle's label and icon only (`text-primary`, the `Expander` read-more pairing on `base-100`) |
| Text | `base-content` | rank, name and score in chips; `text-secondary` only for the placeholder and empty paragraphs on `base-100` |
| Focus | `base-content` | the focus ring on the toggle and each chip |
| Destructive | none | the strip has no destructive action |

Entity colours appear only inside `Avatar` initials (existing behaviour, `text-primary-content` on the entity colour). No other per-entity colour.

## Focus, keyboard and touch

| Property | Contract |
|----------|----------|
| Focus ring | `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base-content` on the toggle and every chip (the `Expander` ring); chips `rounded-lg`. Never `outline-none` without the ring. |
| Tab order | toggle, then each chip in rank order, then the question heading region and the answer input. The strip precedes the question in DOM and focus order; the root layout's focus-on-navigation target stays the question heading (`data-focus-on-nav`), so a new question still lands focus on the heading, not the strip. |
| Keyboard | Enter/Space toggle the disclosure; Enter/Space on a chip open the drawer. No arrow-key model (a plain list of buttons). |
| Touch target | 44 × 44 CSS px minimum on the toggle and on every chip (`min-h-touch`; chips are full width), above WCAG 2.5.8's 24 px. |
| Reduced motion | flip duration 0; nothing else in the strip animates. |

## Copywriting (en; all seven catalogues `en fi sv da et fr lb` get translations; `fr`/`lb`/`et`/`da` flagged for native review)

Keys live in `apps/frontend/messages/<locale>/questions.json` under `questions.resultsPreview`.

| Key | en |
|-----|----|
| `questions.resultsPreview.title` | Your top matches so far |
| `questions.resultsPreview.answerMore` | plural on `numQuestions`: `=1` "Answer 1 more question to preview your results", `*` "Answer {numQuestions} more questions to preview your results" |
| `questions.resultsPreview.empty` | There are no matches to preview. |
| `questions.resultsPreview.rank` | {rank}. |
| `questions.resultsPreview.chipLabel` | {rank}. {name} |
| `questions.resultsPreview.chipLabelWithScore` | {rank}. {name}, {score} match |

`answerMore` uses the project's plural form: `[{ "declarations": ["input numQuestions"], "selectors": ["numQuestions"], "match": { "numQuestions=1": "…", "numQuestions=*": "…" } }]`, `=1` first and `*` last, no CLDR categories (messages README rule 6). `score` in `chipLabelWithScore` is the already-formatted `components.matchScore.score` string, so the label matches the visible score in every locale. After editing, run `paraglide:compile` and `generate:translation-key-type`. No primary CTA, no error state (a missing cell yields the empty text) and no destructive action in this phase.

## Test ids

Fixed in the component. Under the standing test rule the phase adds no canonical test, so `tests/tests/utils/testIds.ts` is not changed in this phase; the keys below are registered under `voter.questions` when Phase 229 adopts the throwaway (decided at planning):

| Key | Value | Element |
|-----|-------|---------|
| `preview` | `voter-questions-preview` | the strip root |
| `previewToggle` | `voter-questions-preview-toggle` | the disclosure button |
| `previewPanel` | `voter-questions-preview-panel` | the labelled region (open only) |
| `previewPlaceholder` | `voter-questions-preview-placeholder` | the "Answer {n} more…" paragraph |
| `previewEmpty` | `voter-questions-preview-empty` | the empty paragraph |
| `previewList` | `voter-questions-preview-list` | the `ol` |
| `previewItem` | `voter-questions-preview-item` | each keyed `li` (carries the flip) |
| `previewChip` | `voter-questions-preview-chip` | each chip button |
| `previewDrawer` | `voter-questions-preview-drawer` | the drawer opened from a chip |

`MatchScore` keeps its own `match-score` id inside each chip.

## Accessibility

- WCAG 2.1 AA. Disclosure per WAI-ARIA (1.3.1, 4.1.2); region named by the toggle; chip names contain their visible text (2.5.3); no live region, so re-ranking is not announced (the intended LIVE-03 behaviour, 4.1.3 does not apply to unrequested reordering); reflow at 320 px without horizontal scroll (1.4.10); 44 px targets; focus visible (2.4.7); no motion under reduced motion (2.3.3 good practice).
- Contrast: `base-content` on `base-200`/`base-300`, `primary` and `secondary` on `base-100` are the theme's existing text pairings, AA in both schemes for the shipped theme and guaranteed for derived themes by Phase 217.
- Axe in the component's mount test for: closed, open before threshold, open with chips (with and without score), and open empty.
- Manual: a screen-reader pass (VALIDATION manual table).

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
