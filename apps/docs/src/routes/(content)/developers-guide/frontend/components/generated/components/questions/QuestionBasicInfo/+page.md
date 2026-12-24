# QuestionBasicInfo

Display the question's expandable information content.

### Properties

- `info`: The info content to show as a plain or HTML string.
- `question`: Optional. When given, the question's pros and cons are shown after the info. The question renders nothing extra if it has no arguments.
- `onCollapse`: A callback triggered when the info content is collapsed. Mostly used for tracking.
- `onExpand`: A callback triggered when the info content is expanded. Mostly used for tracking.
- Any valid properties of an `<Expander>` component

### Usage

```tsx
<QuestionBasicInfo {info}/>
<QuestionBasicInfo {info} {question}/>
```

## Source

- Component: [apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/QuestionBasicInfo.svelte)
- Types: [apps/frontend/src/lib/components/questions/QuestionBasicInfo.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/QuestionBasicInfo.type.ts)
