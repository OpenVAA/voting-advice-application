# RankingDisplay

A ranking, read-only: the ranked choices in rank order, each with its rank number, then, when some choice is unranked, a line listing the unranked ones.

### Properties

- `options`: The choices of the ranking question, in the order the unranked ones are listed. Their number sets the width of the rank column.
- `ranked`: The ranked choices, best first.
- `rangeLabels`: The labels of the two ends of the ranking, shown above and below the list when given and not blank.
- Any valid attributes of a `<div>` element.

### Accessibility

- The ranking is an ordered list. Its own numbering is off, so `role="list"` keeps its semantics in WebKit, which drops them from a list styled `list-none`.
- Each rank number is hidden from assistive technology and the row states its rank in visually hidden text, so the number is read once.
- The range labels are plain text, read in document order around the list.

### Usage

```tsx
<RankingDisplay options={question.choices} ranked={question.getChoices(['b', 'a'])} />
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankingDisplay.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingDisplay.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts)
