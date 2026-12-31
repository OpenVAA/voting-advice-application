---
spike: 056
idea: voter-compare
name: bookmarks-and-comparison
workstream: voter-compare
type: comparison
validates: "Given bookmarks in two elections, when the voter goes between the list and the comparison, then both are one page with the results' tabs, and the comparison reads as one table of information and opinions, also with one entity"
verdict: VALIDATED
related: [047, 048, 053]
tags: [svelte5, comparison, bookmarks, test-bed]
---

# Spike 056: bookmarks and comparison as one page

The operator's list, 2026-12-30, on the app's real components, with city and regional elections that differ in candidates, bookmarks and questions. All of it works, and the operator accepted it on 2026-12-30 (see [Verdict](#verdict)).

## How to run

`./run.sh` serves it on http://localhost:5205. `./build.sh` makes `dist/index.html`; `node checks.cjs` checks it and takes pictures into `shots/`.

## What was asked, and how it is here

| Asked | Here |
| --- | --- |
| Two elections | The picker of the results; the tabs, bookmarks and questions follow it |
| Info questions formatted as opinions | Same text size, weight and alignment, same two and three fifths, same row padding (`src/InfoTable.svelte`) |
| Info and Opinions with a primary background | `bg-primary`, the categories below stay `base-300` |
| Tabs full width | Overruled in round 2 |
| Comparing one | From one bookmark. One alone shows its comments in place, and has no order by difference |
| Card colours inverted | Chosen shaded and left out white; the other way round, or chosen in the primary colour (options) |
| Checkbox in the card, after the score | A sibling of the card's own button, in the same frame |
| Cards wrap on wide screens | From 640 px |
| Order as a sort icon on the Opinions block | A menu, or the device's picker (option); a pill since round 6 |
| Other orders global, without headings, with tags | `src/order.ts`; `flat` in `src/QuestionList.svelte` |
| One view, Compare between the tabs and the list | One button that turned to "Back to list"; a close button in the box since round 7 |
| No "Take the list with you", "Share the list" | Done |

## Round 2, the same day

| Asked | Here |
| --- | --- |
| White avatar circle, no background on the initials | The `figure` of `Avatar` is white on a tinted card |
| Hover on the whole card | The frame shades, checkbox included. The card is the app's `EntityCard` (`subcard`), whose own shade covers only its button, so it is off here |
| Tabs as in the results | As wide as the list in both views, only the background from edge to edge |
| Counts | Beside the label, regular weight, secondary colour, no parentheses (`src/CountTabs.svelte`) |
| Inverted colours | Option: intro tinted; tabs, list and comparison on white, listed cards tinted |
| Ingress | "You can also compare bookmarked contestants.", also with one bookmark |
| Tinted box "Comparing {count} candidates" | With the compare icon, compact cards, and the count of those chosen |
| Any avatar opens the details | The app's `EntityDetails` in its `DrawerHost`: a column beside the page where there is room, a drawer where there is not. Cards open it too |

The markers on the answers lie under the button that opens a question for editing, so a press is matched to the marker by its place (`markerAt` in `src/Comparison.svelte`), and a press beside them still edits. They are not in the Tab order: the cards open the same details from the keyboard. While a question is being edited, its markers do not open anything.

## Round 3, the same day

| Asked | Here |
| --- | --- |
| Small vertical cards | Option: the coloured marker, name, list (short name) and checkbox, 108 px wide, three to a row on a phone. No portrait, score or election symbol |
| Score section above the information | The match, then a row of gauges for each category when there is more than one. Set as the information, by `InfoTable` with `scores` |
| Headings and lines to the edges of the screen | The rows are as wide as the page and their content is padded (`--pad`), since a background that bleeds is cut off by the part that scrolls sideways. With the details open beside, they end at the column |
| Small category tags | In the app: `size="sm"` of `CategoryTag` and `ColorTag`, used by `OpinionQuestion` in all three lists |

## Round 4, the same day

"Back to results" stands below the sharing buttons, above the elections. It leads nowhere here, as the bed has no results.

## Round 5, the same day

The title of the box is one step smaller (`text-md`), the box is as wide as its widest row of cards or its title (`fitRows`, since CSS gives a list that wraps all the room there is), and an option makes it tinted, outlined or none. Without the tint, every card has a tinted line, so that the white ones show.

## Round 6, the same day

| Asked | Here |
| --- | --- |
| A line between folded headings | 1 px, as between the categories |
| Category tag below the question when that stands beside the answers | In the app's `OpinionQuestion`, so in every list that is wide enough |
| The order as a pill after the title | "By category", "By difference", "By disagreement" and "By importance"; the menu has the full names. Gone while the section is folded. The note under the title is gone |
| A folding category changed its padding | A fault of the app's `OpinionQuestionList`: while it folds, the list has a box, and so got the 20 px of a `ul`. Fixed there |

## Round 7, the same day

"Back to list" is gone: a close button in the upper corner of the box returns to the list. The box is at least as wide as the tabs. The focus moves to the close button and back, as the pressed button goes each time.

## Round 8, the same day

- The title of the box stands exactly where the text of "Compare side by side" did, and a press on it closes too. For the keyboard there is the close button.
- The pill is `base-300` with neutral, regular text.
- A press on the open menu reached the markers under it, since `markerAt` looked through everything on top. It now looks only through the edit button of the marker's own question, so sticky rows keep their presses too, and a press beside the open menu only closes it.

## Verdict

Accepted by the operator, 2026-12-30, with these options, which are now the defaults of the bed:

| Option | Chosen |
| --- | --- |
| Colours | Intro tinted, list white with tinted cards |
| Cards to compare | Small and vertical, no portrait or score |
| Box around the cards | Tinted |
| Card in the comparison | White, left out tinted |
| Sort pill opens | A menu of the app |
| Order of the list | Best match first |

With four changes, made in the bed:

- Only bold and normal weights. The title "Comparing N candidates" is bold.
- The order pill is set as `small-label`: small capitals in the secondary colour.
- "Back to results" is a primary button.
- On a phone the three ways to share are behind one "Share list" button that opens a menu (`src/ShareMenu.svelte`).

## Round 9, the same day: "Add more", accepted

Asked for: a vertical ghost card "+ Add more" in the tinted box that opens a compact list with the search bar, for the election and the type in view, without those already bookmarked. The same button at the end of the list, on the right of "Clear bookmarks".

- `src/AddMore.svelte` is the popup. A press anywhere on a row adds: the bookmark is made, and in the comparison the contestant is compared at once. The popup stays open for the next one.
- The order is best match first. The popup keeps its size while the search narrows the list.
- One sentence tells who was added and how many are compared, also to a screen reader.
- The focus starts on that sentence and not in the search field, which would open a phone's keyboard over the list. After adding it goes to the next row, and at the end back to the button that opened the popup.
- Without anyone left to add, both buttons go.

Accepted by the operator, 2026-12-30: the card has no frame, and an added contestant leaves the popup's list at once. Both are the bed's defaults, and the other options stay as in the verdict above.

After the operator's first look:

- Clearing emptied only what was added on the page: the bed kept the bookmarks the voter came with in the list. Now it all goes at once. The app never had this bug.
- The tabs always show, with zeros too. In a tab without bookmarks there is no comparison and no "Clear bookmarks", only "+ Add bookmarks", in the middle.
- The buttons are as far from the last card as the cards from each other, in the app too.

Made in the app at the same time, and in the bed: no icon for editing the answers in the header, the bookmarks icon before "Your bookmarks", "Full results" with the results icon, "Clear bookmarks", and an order pill that fades.

## Taken without asking

- The app has **three** other orders, not two: difference, distance and importance. All are global.
- **Pinned questions stay first** in every order, with their tags.
- The list has no search or filters, unlike the results.
- In the bed a bookmark removed in the list stays there until the voter leaves the page. The operator ruled otherwise on 2026-12-30: in the app the card leaves at once.
- The candidates left out stay left out while the voter goes between the views.

Not in the bed: the notes on bookmarks of other selections, and sharing itself.

## For the build

- `/bookmarks/compare` should stay as the address of the comparison, so that the browser's Back button returns to the list and a reload keeps the view. Both addresses need one layout that holds the tabs.
- `comparisonGroups` asks for two of a type today; it becomes one.
- `orderQuestions` sorts within categories; every order but `app` becomes global. Its tests and the E2E specs that read the order select change.
- `Tabs` gets an optional count. `AnswerMarker` gets a way to tell whose it is. `CategoryTag` on pinned questions is in the app already.
- The circle of the initials in `Avatar` has the colour of a shaded card and needs white there. With the inverted colours so do the tracks of the score gauges and the bookmark button's hover.
- `OpinionQuestion`, `OpinionQuestionList` and `EntityInfoTable` need an inline padding that the page can set, instead of `px-12`.
- `EntityInfoTable` gets the scores, or shares its rows and header with a table of its own.
- `EntityCard` needs a form whose frame, not its button, shades on hover.
- New or changed texts in seven languages: By category, By difference, By disagreement, By importance, Close the comparison, Back to results, Share the list, the sentence on comparing, Comparing {count}, Score, Choose at least one, no bookmarks in this election.

For "Add more", which is built in the app as `AddBookmarks`:

- `ModalContainer`'s `autofocusId` takes nothing with `tabindex="-1"`, although its documentation says it does, since `isFocusable` refuses it. The bed sets the focus itself.
- `EntityList` starts again from its first page when the listed entities change, so adding from its second page would jump back. The popup needs pages, or cards laid out only when in view, for the hundreds of candidates of a real constituency; the bed lists all.
- `ComparisonPicker` mounts its list anew for other entities, which would lose the focus of the button in it. The bed observes the same list again instead.
- The app shows only the tabs of types with bookmarks, and nothing below the intro without any. Both change together with "Add more", as an empty tab has nothing else to offer. The text for no bookmarks, which sends the voter to the results, then has to name the button too.

Not tried: a real phone, Safari, Firefox, right-to-left.
