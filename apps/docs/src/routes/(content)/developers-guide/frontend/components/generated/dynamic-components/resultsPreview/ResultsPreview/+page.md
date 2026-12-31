# ResultsPreview

# Results preview

A disclosure on the question pages showing the voter's top matches so far: one chip per match with its rank, avatar and name, and the match score when the setting asks for it. A chip opens the entity's details through `onOpenEntity`.

The preview is off unless the project enables it. Below the minimum number of answers an opened preview says how many more answers are needed. It opens by itself only when `initiallyOpen` is set and the threshold was already met when the current question appeared, so it never opens under the voter's pointer while they answer. The voter's own open or closed choice lasts for the session and wins over the setting. The matches are read only while the preview is open. `TopMatches` draws them, and animates a change in the ranking.

### Properties

- `questionId`: The id of the question on the page.
- `onOpenEntity`: Called with the match whose chip was activated.
- Any valid attributes of a `<div>` element.

### Settings

- `questions.resultsPreview`: Whether the preview is shown, for which entity type, how many matches, whether with the score, from how many answers and whether it opens by itself. When the voter has several elections, its `electionId` names the one whose matches are shown; without it, or when that election is not selected or has no nominations of the entity type, the preview shows the election whose results are in view, or else the first selected one with such nominations.
- `matching.minimumAnswers`: The lowest number of answers from which the preview lists matches.

### Tracking events

- `resultsPreview_open`: Dispatched with `trigger: 'voter'` when the voter opens the preview, and with `trigger: 'auto'` the first time in the page life it opens by itself.
- `resultsPreview_close`: Dispatched when the voter closes the preview.
- `resultsPreview_shown`: Dispatched the first time in the page life the open preview lists matches, with the number of answers then.
- `resultsPreview_entity`: Dispatched when a chip opens an entity, with the entity type and the match score, also when the score is not shown.

### Accessibility

- The toggle is a disclosure button with `aria-expanded`, controlling a region it names.
- There is no live region: a change in the ranking is not announced, and the voter reads it by moving to it.
- Each chip's accessible name holds every string shown in the chip: the rank, the name and the score.

### Usage

```tsx
<ResultsPreview questionId={question.id} onOpenEntity={(match) => (previewEntity = match)} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.type.ts)
