# RankingCompare

An entity's ranking beside the voter's, as a table: a row per rank, the entity's choice on the left and the voter's on the right, under the headings of the Likert answer display, the entity's label and `questions.answers.yourAnswer`. The rank numbers are on the left only, in a column as wide as the largest rank.

- A rank both sides gave the same choice is one cell spanning both sides.
- Ids in either answer that are not among `options`, and repeats of an id, are skipped. A side with fewer ranks leaves its cells empty below its last one.
- When either side leaves a choice unranked, a last row lists each side's unranked choices.
- The layout is fixed with both sides one width; the choices wrap and align to the top of their cells.

### Properties

- `options`: The choices of the ranking question, in the order each side's unranked ones are listed.
- `entityAnswer`: The ids of the entity's ranked choices, best first.
- `voterAnswer`: The ids of the voter's ranked choices, best first.
- `entityLabel`: The heading of the entity's column.
- `caption`: The table's name, read by screen readers only.
- Any valid attributes of a `<table>` element.

### Accessibility

- The table is named by its visually hidden caption. Each rank is a row header and each side a column header, so a screen reader names every cell by its rank and side.
- A screen reader names a spanned cell by its first column header only, so a shared cell lists the rank's and both sides' headers in `headers` and starts with visually hidden text naming both sides, in the Likert display's form `{yourAnswer} & {entityLabel}`.
- Each rank number is hidden from assistive technology and its row header states the rank in visually hidden text, so the number is read once.
- The element ids come from `$props.id()`, so two tables on one page share none.

### Usage

```tsx
<RankingCompare
  options={question.choices}
  entityAnswer={['a', 'b']}
  voterAnswer={['b', 'a']}
  entityLabel={entity.shortName}
  caption={question.text}
/>
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankingCompare.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingCompare.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankingCompare.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingCompare.type.ts)
