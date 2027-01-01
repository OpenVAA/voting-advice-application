---
spike: 052
name: two-column-test-bed
workstream: voter-compare
type: comparison
validates: "Given a wide screen, when anything opens that is a drawer today, then it takes a second column beside the page, on any page of the app, and is the same drawer again when there is no room"
verdict: VALIDATED
related: [031, 034, 047, 048]
tags: [svelte5, layout, drawer, results, comparison, test-bed]
---

# Spike 052: a second column for the whole app

Phase 336. The question: can popups and other content take a second column wherever there is room, with the results list beside an open candidate as the first use?

It can, with one drawer host that is a modal drawer on a narrow screen and a column on a wide one. No opener changes. Built in Phase 336 with the defaults below, on the operator's word of 2026-12-29 to go on and leave the hard choices for the next day.

## Asked for (operator, 2026-12-29)

- With enough room the results list moves to the left when a popover opens, and the popover goes to the right. Quick results are not shown then when answers are edited; the list does that work.
- As generic as possible: a change to the whole app that lets popups or other content take a second column.

## First round (operator, 2026-12-29)

> * Don't use 2 cols for the quick results while answering.
> * Start 2 cols from 900 with a narrow list which expands to equal at 1024 or so
> * Open the edit my answers on the left
> * Slide the 2nd col in from its side of the screen

- The best matches stay in the question's page, as in the app today. The option is gone. The question's background information still opens in a column.
- Two columns from 900 px. The column is 476 px at once, and the list grows from 352 px to the same 476 px at 1024. Above that the two grow together, to 576 px each.
- The answer editor opens at the left (the start side) with the list at its right. Candidates, filters and background information open at the right.
- One column at a time: opening a candidate while the answers are open sends the answers out at the left as the candidate comes in at the right, and the list crosses over. The pressed card keeps its height on the screen.
- A column comes in from its own edge of the screen and goes out there, in 280 ms, together with the list. Nothing moves with reduced motion.

## Built

One HTML page on the app's own components (`EntityCard`, `EntityDetails`, `AnswerEditor`, `OpinionQuestionList`, `EntityComparison`, `ResultsPreview`, `TopMatches`, `QuestionExtendedInfoButton`), its openers (`openEntityDrawer`, `answerEditorDrawer`), its `drawerHost` state, its answer, weight, pin and bookmark states, and real matching. The candidates are spike 048's. `Shell.svelte` stands in for `Layout`, `ColumnHost.svelte` for `DrawerHost`, `Filters.svelte` for the filters, and there is no routing.

| Page | At the left | At the right |
| --- | --- | --- |
| Results | your answers | a candidate, filters |
| Question | none | background information, a candidate from the best matches |
| Compare | none | a candidate, a cut text |

"Clear answers" on the results is there to show a popup that stays modal, above an open column.

`./run.sh` installs, builds and serves it on http://localhost:5201. `./build.sh` makes `dist/index.html`, `node checks.cjs shots` checks that file. `src/knobs.ts` lists every option.

Checked at 390, 768, 900, 1024, 1280 and 1600 px, light: no sideways overflow, axe (WCAG 2.1 A and AA) clean, keyboard, reduced motion, every option once at 390 and 1440. The cards' names are whole and nothing overflows at 900, 920, 960, 1000 and 1024 px. The slides were followed frame by frame: no scroll bar, and the pressed card stays at its height. Not checked: right-to-left text, dark colours, Safari and Firefox, a screen reader, long lists.

## Found

- **One `<dialog>` serves both ways.** With the `open` attribute it stands in the layout's grid; with `showModal()` it is today's drawer. Resizing the window across the limit keeps the content mounted, so the chosen tab stays. The scroll position was not checked.
- **Two sides need two hosts.** Tab has to go the way the eye does, so the left column stands before the page in the document and the right one after it. One dialog moved between the two places would lose its state. Each host shows only the payloads of its side, also as a drawer.
- **A column that leaves is taken out of the layout first**: fixed where it stands, inert, then moved to its edge, while the page takes its room.
- **The list alone narrows below 1024.** Its cards hold at 352 px, about a small phone. The editor and the entity details keep 476 px, where the answer scales need the room.
- **Set `open`, do not call `show()`.** `show()` runs the browser's focusing steps, which scrolled the page to the column.
- **The page must be measured before the layout changes.** An `$effect.pre` in the layout ran too late. The layout therefore follows in a second step: measure, change, `tick()`, correct the scroll position, animate. All of it is before the next paint.
- **The pressed card must be held in place.** Its height and those above it change with the column's width, most of all with slimmer cards. Correcting the scroll position by the card's shift is exact, also far down the list.
- **`headerOnly` draws the card anew** (its bookmark wrapper goes), which loses the focus. Slimming through `cardContents` does not.
- **A list that re-sorts needs `overflow-anchor: none`**, since the browser's scroll anchoring may follow a card that moves.
- **"Everything scrolls together" is the weak way to scroll:** the column has to start wherever the voter is, and leaves the view as the list is scrolled.
- **DaisyUI owns the class `modal`**: on the host it hides the backdrop.
- **Room is the page's matter as much as the screen's.** The comparison needs 44 rem of its own, so it has two columns from 1224 px, not 1024.

## Recommended defaults

| Option | Default | Why |
| --- | --- | --- |
| Two columns from | 900 px | Ruled. |
| Equal widths from | 1024 px | Ruled. The list is narrower below. |
| Cards | as now | They fit at 352 px too, and the list does not change shape on opening. |
| Open card | outline | Seen at once, without greying the names being compared. |
| Scrolling | page scrolls, column stays in view | The document stays the list's scroller, so scroll restoration and links into the list work as now. |
| Nothing open | list in the centre | The page is today's until something is opened. |
| Another candidate | same tab and place | The same question can be read candidate after candidate; the name stays in the column's head. |
| Order changes | list stays | The top of the list is the result; the page does not jump. |

## For the operator to choose

1. What stands beside the results when nothing is open: nothing, or your answers at the left all the time? With the answers there, the list crosses over each time a candidate is opened or closed, so nothing is the better default.
2. Full or slimmer cards beside an open column.
3. Whether the list stays or follows the open candidate when an answer changes the order. Far down the list the open card can leave the view.
4. Whether the Contestant App gets it at the same time. The Admin App is better left for later: it fills the window and has no drawer host.

## Which popups fit

- **In the column:** entity details, answer editor, question background information, the cut texts of the comparison, filters. All but the filters go through `drawerHost` already.
- **Stay modal**, since they ask for a decision before anything else: data consent (`DataConsentPopup`), saved answers, `ClearAnswersModal`, `ConfirmDialog`, `LeaveDialog`, `TimedModal` and logout, the Admin App's edit, import and export dialogs, and `popupQueue` as a whole. Feedback and support are short forms: modal too.
- **Neither:** the navigation menu, video settings, tooltips.

## Proposed API

**Popups.** `DrawerPayload` (`lib/components/modal/drawerHost/drawerHostState.svelte.ts`) gets `placement?: 'column' | 'modal'`, default `'column'`: every present payload fits, and `side?: 'start' | 'end'`, default `'end'`, which only `answerEditorDrawer` sets. The sides are logical: with right-to-left text the start is at the right. `side` has no effect on the drawer, and a payload opened `over` another stands on that one's side. `open`, `close`, `over`, `onDismiss` and `shape` stay. `shape` is ignored in the column.

**Permanent content.** Not needed yet, unless your answers are always shown. It would be a `<SecondColumn title side>` in the page that registers its snippet with the layout context (`src/Beside.svelte` here).

**Page width.** `useSecondColumn({ minMain, maxMain })` on the same context, for a page that needs more than the default 22 and 36 rem, or `false` for a page that never has a second column (front page, intro, sign-in).

**Reading it.** `secondColumn.hasRoom` and `.side` (undefined with one column), reactive accessors: read them as `layoutCtx.secondColumn.X`, never destructured.

**Who gets the column.** 1. The popup on top. 2. The popup below it, kept mounted, when the upper closes ("Back"). 3. Nothing: one column. A second popup not marked `over` replaces the first, as now, also when it is for the other side: there are never three columns. Modals are above all of it.

**Focus and Escape.** Opening moves the focus to the dialog, which has the content's name and `tabindex="-1"`; the page stays in reach with Tab. Another entity in the open column does the same. Closing returns it to what was pressed last. The document has the start column, the page and the end column in this order. Escape closes the column from anywhere, unless a modal or a `popover` is open, which takes it first (`openDialogs.ts` holds modals only, so the column is not pushed there). `aria-modal` only as a drawer.

## Notes for the build

- `lib/layouts/main/Layout.svelte`: the grid of a start column, `main` and an end column, below the header. The hosts move in here through snippets from each app's root layout, where it is now after `<Layout>` (`routes/(voters)/+layout.svelte`, `routes/contestant/+layout.svelte`), so that they still read that app's contexts. `drawerHost.register` warns of a second host and must count the pair as one. An app without the snippets has no second column.
- `DrawerHost.svelte`: a `side`, the two ways of opening, a head with the close button at the top in the column, and the entity's name there once scrolled. `AnswerEditor` has a sticky head of its own; its title and the close button should share a row.
- The page's own width: `MainContent.svelte` and about 20 files set `max-w-xl`. That is a maximum and shrinks by itself. Components that answer to the screen's width with `sm:` or `match-w-*` need a look at 476 px, and the page's own at 352 px.
- Server rendering: popups open in the browser only, so the server always renders one column.
- The voter's quick results: `AnswerEditor` leaves them out when `voterTools.resultsPreview` is off. Give it a prop instead, set by the results page from `hasRoom`, since the same editor keeps them on other pages.
- `EntityList.svelte`: keyed items (it has none), `animate:flip` and `aria-current` on the open one. It shows 50 at a time; measure the animation on a list of that length together with `content-visibility: auto`.
- Results page (`results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]/+page.svelte`): stays one page node, so the list is not mounted anew. Replace the history entry when one candidate takes another's place in the column, or Back goes through every one of them.
- `(located)/+layout.ts` must go on reading the URL untracked: with the list in view, a rerun would be seen at once.
- `lib/utils/viewTransition.ts`: `startViewTransition` strips the names when `dialog[open]` matches. The column matches too; the test has to be `dialog:modal`. Overlay navigations still get no document transition, since the move has its own. With names on, the header's and the page's groups are drawn over the column during any other transition, so the column needs a `view-transition-name` of its own.
- Root `afterNavigate` (`routes/+layout.svelte`) calls `focusNavigationTarget`, which moves the focus to the page's heading. Behind a modal drawer that has no effect; beside a column it takes the focus from the opened candidate and, on closing, from the card. Overlay navigations must skip it.
- The header is not sticky, so the column's height is the window's less what shows of the header. The header stays above both columns.
- `answerEditorDrawer` and `closeOnNavigation` close on any navigation. In the results the entity drawer is a navigation, so a candidate opened while the answers are open closes them, as here. That close is instant today (`instant: true`); it must slide when a candidate takes over.
- Filters (`EntityListWithControls.svelte`) are in a `Modal` of their own and would move to `drawerHost`.
- Settings: none needed. Room alone decides.
- Tests: the drawer specs run at which width decides which way they see. Pin the present ones below 900 px and add a project for the column.
