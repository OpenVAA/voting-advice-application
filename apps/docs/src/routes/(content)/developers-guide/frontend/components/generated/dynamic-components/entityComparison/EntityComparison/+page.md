# EntityComparison

Entities of one type and election side by side: how well they match the user, their basic information in columns, and their answers to the opinion questions together with the user's own.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext`.

### Properties

- `entities`: The entities to compare. One alone is compared with the user.
- `questions`: The opinion questions, in the order to show them.
- `infoQuestions`: The info questions whose answers to show. Default: `[]`
- `order`: The order the questions are given in. Default: `'category'`
- `orders`: The orders the user can choose from in the heading of the opinions. Default: `[]`
- `answers`, `questionWeights`, `pinnedQuestions`, `editable`: As in `OpinionQuestionList`.
- Any valid attributes of a `<div>` element
- The CSS variable `--table-pad`: The room at the sides of the content, inside lines and backgrounds as wide as the component. Default: `0.75rem`

### Callbacks

- `onOrder`: Called with the order the user chooses.
- `onOpenEntity`: Called with an entity when the user presses its marker.

### Settings

- `entityDetails.contents`: Whether the basic information and the opinions are shown, by the type of the entities. Both are when the setting has neither for the type.
- `questions.showCategoryTags`: Whether the questions stand under the names of their categories, or have the tags of theirs when the order goes across them.

### Accessibility

- The markers are no Tab stops, which would be one for each entity in every question. Place `ComparisonPicker` or other buttons that open the same entities beside this component.

### Usage

```tsx
<EntityComparison {entities} {questions} {infoQuestions} answers={voterCtx.answers} editable />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityComparison/EntityComparison.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/EntityComparison.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityComparison/EntityComparison.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/EntityComparison.type.ts)
