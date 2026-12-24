# RankingInput

An input that ranks choices in order of preference. The choices not yet ranked form a pool below the ranking; pressing one adds it to the end of the ranking, and each ranked row has a Move up and a Move down button.

How many choices must be ranked follows the effective bounds of `minSelections` and `maxSelections` (`getEffectiveSelectionBounds` from `@openvaa/data`). The component uses them to choose its controls, the cap and the colour of the count sentence only: the caller decides whether a value is valid.

- Where a partial ranking is allowed each ranked row has a Remove button. Where every choice must be ranked a ranked choice cannot be removed, and a Start over button empties the ranking while anything is ranked.
- At the effective maximum the pool is hidden and a sentence names the cap and how to rank another choice.
- A sentence below the input states how many choices to rank, until every choice is ranked. With `warnUnmetConstraint` it is drawn in the warning colour while the number ranked is outside the bounds.
- While nothing is ranked a hint says to pick the choices in order of preference, followed by `hint` when it is given.
- `locked` shows the ranking as `RankingDisplay` does, with no control. `disabled` renders every control disabled.
- `rangeLabels`, when given and not blank, are shown above and below the ranking, outside the area a drag drops on.

### Properties

See `RankingInput.type.ts`. Any valid attributes of a `<div>` element are passed to the group; an `aria-describedby` is placed before the group's own descriptions.

### Bindable functions

- `focus`: Moves focus to the first pool row, else to the first enabled control of the first ranked row, else to Start over.

### Accessibility

- The input is a group named by `label` unless `aria-labelledby` is given. It contains no heading: the page that hosts it owns the outline.
- Each pool row is a native button named after the choice, the rank it would take and `label`, so Enter and Space add it as a click does. VoiceOver names only the pool's list when Tab enters the input, so the name carries the question.
- The ranked rows are rendered by their position, so a move changes the rows' text rather than moving a row, and the focused button keeps focus.
- Each row's buttons are named after the action, the choice, its rank of the ranks asked for and `label`. Each move button is disabled at its end of the ranking.
- After an add focus goes to the pool row that took the added one's place, else to the previous one; once the pool is gone, to the added row's Move up.
- After a move focus goes to the moved row's button of the same direction, or to its other button when that one is now disabled.
- After a removal focus goes to the Remove of the row now at that position, else to the previous row's, else to the first pool row; after Start over, to the first pool row. Focus never falls to the page or to a heading.
- The range labels, then the count sentence, and the cap sentence while it is shown, describe the group; the count sentence also describes each pool row.
- Ranked rows, by their handle, and pool rows drag with a mouse or a pen; on touch only a ranked row's handle drags, so a swipe that starts on the pool scrolls the page and a tap adds the row. A cue shows where a drop would land; a release at the dragged row's own place or far outside the list, Escape, or leaving the window cancels the drag. Every drag has a button equivalent. After a drop that changes the ranking, focus goes to the dropped row's first enabled control: Move up, Move down, Remove, else Start over.
- An assertive live region, rendered from the start, announces each change: the choice, its rank of the ranks asked for and how many ranks are left. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus.

### Usage

```tsx
<RankingInput label="Policy priorities" options={question.choices} bind:value />
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankingInput.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingInput.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankingInput.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingInput.type.ts)
