# QuestionInfo

Show a question's info: the button that opens its extended info while that is enabled and the question has any, else the basic info expander, else nothing.

### Dynamic component

This is a dynamic component, because it reads the settings and sends tracking events via `AppContext`. The extended info opens in the app's `DrawerHost`.

### Properties

- `question`: The question whose info to show.
- `showArguments`: Whether the basic info expander also shows the question's pros and cons, in which case a question with arguments but no info text gets the expander too. @default `false`
- `data-testid`: The test id of the basic info expander.

### Tracking events

- `questionExtendedInfo_open`: The extended info is opened.
- `questionExtendedInfo_collapseSection`, `questionExtendedInfo_expandSection`: A section of the extended info is collapsed or expanded. Contains the section's `title`.
- `questionInfo_collapse`, `questionInfo_expand`: The basic info is collapsed or expanded.

### Settings

- `questions.interactiveInfo.enabled`: Whether a question with extended info (info text, info sections, arguments or terms) shows the extended-info button instead of the basic info expander.

### Usage

```tsx
<QuestionInfo {question} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/questionInfo/QuestionInfo.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/questionInfo/QuestionInfo.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/questionInfo/QuestionInfo.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/questionInfo/QuestionInfo.type.ts)
