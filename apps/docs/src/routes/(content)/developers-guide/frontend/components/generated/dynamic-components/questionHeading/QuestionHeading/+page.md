# QuestionHeading

Show a `Question`'s text and metadata, such as category and applicable elections.

### Dynamic component

This is a dynamic component, because it accesses the settings via `AppContext` and selected elections from `VoterContext` or `ContestantContext`.

### Properties

- `question`: The `Question` whose text and metadata to show.
- `questionBlocks`: The `QuestionBlocks` containing the question.
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default false
- Any valid properties of a `HeadingGroup` component.

### Accessibility

- The `<h1>` with the question's text is the page's focus target after a navigation (see `focusNavigationTarget`), so a screen reader reads the question first. The metadata stands before it.

### Settings

- `questions.showCategoryTags`: Whether to show the category tags.
- `questions.showQuestionNumber`: With category tags shown, whether to show the overall question number "Question n/N" after the tag instead of the tag's in-category suffix. Without category tags the overall number is always shown. The heading is shared, so this applies in both the Voter and the Contestant App.

### Usage

```tsx
<QuestionHeading id="{question.id}-heading" {question} questionBlocks={selectedQuestionBlocks}/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.type.ts)
