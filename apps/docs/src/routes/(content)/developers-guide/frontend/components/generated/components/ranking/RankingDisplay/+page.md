# RankingDisplay

A ranking, read-only: the ranked choices in rank order, each with its rank number, then, when some choice is unranked, a line listing the unranked ones.

Ids in `answer` that are not among `options`, and repeats of an id, are skipped, and the ranks of the others follow on without a gap.

### Properties

- `options`: The choices of the ranking question, in the order the unranked ones are listed.
- `answer`: The ids of the ranked choices, best first.
- Any valid attributes of a `<div>` element.

### Accessibility

- The ranking is an ordered list. Its own numbering is off, so `role="list"` keeps its semantics in WebKit, which drops them from a list styled `list-none`.
- Each rank number is hidden from assistive technology and the row states its rank in visually hidden text, so the number is read once.

### Usage

```tsx
<RankingDisplay options={question.choices} answer={['b', 'a']} />
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankingDisplay.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingDisplay.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts)
