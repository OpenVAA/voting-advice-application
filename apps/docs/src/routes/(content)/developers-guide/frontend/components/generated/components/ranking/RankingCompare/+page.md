# RankingCompare

Another side's ranking, such as an entity's, beside the voter's, as a table: a row per rank, the other side's choice on the left and the voter's on the right, under the headings `QuestionChoices` uses in display mode, `otherLabel` and `questions.answers.yourAnswer`. The rank numbers are on the left only, in a column as wide as the largest rank.

- A rank both sides gave the same choice is one cell spanning both sides.
- A side with fewer ranks leaves its cells empty below its last one.
- When either side leaves a choice unranked, a last row lists each side's unranked choices.
- The range labels, when given and not blank, are one-cell rows over all columns: the top one first, the bottom one after the last rank.
- The layout is fixed with both sides one width; the choices wrap and align to the top of their cells.

### Properties

- `options`: The choices of the ranking question, in the order each side's unranked ones are listed. Their number sets the width of the rank column.
- `ranked`: The voter's ranked choices, best first.
- `otherRanked`: The other side's ranked choices, best first.
- `otherLabel`: The heading of the other side's column.
- `caption`: The table's name, read by screen readers only.
- `rangeLabels`: The labels of the two ends of the ranking.
- Any valid attributes of a `<table>` element.

### Accessibility

- The table is named by its visually hidden caption. Each rank is a row header and each side a column header, so a screen reader names every cell by its rank and side.
- A screen reader names a spanned cell by its first column header only, so a shared cell lists the rank's and both sides' headers in `headers` and starts with visually hidden text naming both sides, with the message `QuestionChoices` uses, `questions.answers.yourAndOtherAnswer`.
- Each rank number is hidden from assistive technology and its row header states the rank in visually hidden text, so the number is read once.
- The element ids come from `$props.id()`, so two tables on one page share none.

### Usage

```tsx
<RankingCompare
  options={question.choices}
  ranked={question.getChoices(voterAnswer)}
  otherRanked={question.getChoices(entityAnswer)}
  otherLabel={entity.shortName}
  caption={question.text}
/>
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankingCompare.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingCompare.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankingCompare.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankingCompare.type.ts)
