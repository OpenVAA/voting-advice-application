# EntityInfoTable

The basic information of several entities, with a row for each thing told and a column for each entity: the party or alliance that nominated them, their election symbol and their answers to the info questions. Or their scores: the match as a whole, and that of each category when there are several.

It is laid out as `OpinionQuestionList`, below which it can stand.

The entities' markers and names stand in a row that sticks to the top while the rows are in view. When the columns do not fit, the rows scroll sideways and the markers follow them. A long answer is cut to three lines, with a button that opens all of it in a drawer. Rankings share one column of rank numbers on the left.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext` and opens the app's drawer.

### Properties

- `entities`: The entities to compare.
- `questions`: The info questions whose answers to show. Default: `[]`
- `content`: `'info'` for the basic information, `'scores'` for the scores. Default: `'info'`
- Any valid attributes of a `<div>` element
- The CSS variable `--table-top`: How far from the top of the scrolled view the row of markers sticks. Default: `0px`
- The CSS variable `--table-pad`: The room at the sides of the content, inside lines as wide as the table. Default: `0.75rem`

### Accessibility

- The row of markers is hidden from assistive technology, which hears the entity's name in each cell instead.

### Usage

```tsx
<EntityInfoTable {entities} questions={infoQuestions} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityComparison/EntityInfoTable.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/EntityInfoTable.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityComparison/EntityInfoTable.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/EntityInfoTable.type.ts)
