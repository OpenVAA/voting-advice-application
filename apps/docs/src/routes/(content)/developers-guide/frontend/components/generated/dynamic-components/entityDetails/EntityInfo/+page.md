# EntityInfo

Used to show an entity's basic info and their answers to `info` questions in an `EntityDetails` component.

### Dynamic component

This is a dynamic component, because it accesses `appSettings` and `dataRoot` from `AppContext`.

### Properties

- `entity`: A possibly wrapped entity, e.g. a candidate or a party, or its `Match`.
- `questions`: An array of `info` questions.
- `linkParent`: Whether the nominating organization links to its results page. Default: `true`
- Any valid attributes of a `<div>` element

### Settings

- `results.sections: 'organization'`: Whether to show a link to the nominating organization, unless `linkParent` is `false`.
- `survey.showIn: 'entityDetails'`: Whether to show the survey banner.

### Usage

```tsx
<EntityInfo entity={candidate} questions={infoQuestions} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityDetails/EntityInfo.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityDetails/EntityInfo.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityDetails/EntityInfo.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityDetails/EntityInfo.type.ts)
