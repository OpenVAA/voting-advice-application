# RankingCompare

Rankings beside each other, such as the voter's and those of entities, as a table: a column for each ranking and a row for each rank, with the rank numbers on the left.

- Neighbouring rankings with the same choice at a rank share one cell.
- A ranking with fewer ranks leaves its cells empty below its last one.
- A ranking of nothing has the mark of a missing answer at the first rank.
- The range labels, when given and not blank, are one-cell rows over all columns: the top one first, the bottom one after the last rank.
- The columns are of one width; the choices wrap and align to the top of their cells.
- With one ranking besides the voter's, the columns are headed by `questions.answers.yourAnswer` and the answerer's short name. With several, the answerers are headed by their markers, the choices in the voter's place have the primary colour, and the table scrolls sideways when the columns do not fit, with the rank numbers kept in view.

### Properties

- `options`: The choices of the ranking question, whose number sets the width of the rank column.
- `rankings`: The rankings in the order to show them, each as `{ answerer, ranked }`. The voter's own has no `answerer`.
- `caption`: The table's name, read by screen readers only.
- `rangeLabels`: The labels of the two ends of the ranking.
- `hideHeadings`: Whether only assistive technology gets the columns' headings, for a table under columns headed already.
- `onShadedBg`: Whether the ranking is on a shaded background.
- Any valid attributes of a `<table>` element.

### Accessibility

- The table is named by its visually hidden caption. Each rank is a row header and each ranking a column header, so a screen reader names every cell by its rank and side.
- A screen reader names a spanned cell by its first column header only, so a shared cell lists the rank's and all its sides' headers in `headers` and starts with visually hidden text naming the sides.
- Each rank number is hidden from assistive technology and its row header states the rank in visually hidden text, so the number is read once.
- The element ids come from `$props.id()`, so two tables on one page share none.

### Usage

```tsx
<RankingCompare
  options={question.choices}
  rankings={[
    { answerer: { entity }, ranked: question.getChoices(entityAnswer) },
    { ranked: question.getChoices(voterAnswer) }
  ]}
  caption={question.text}
/>
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankingCompare.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingCompare.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankingCompare.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingCompare.type.ts)
