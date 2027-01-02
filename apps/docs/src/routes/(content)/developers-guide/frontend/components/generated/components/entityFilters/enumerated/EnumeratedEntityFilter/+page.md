# EnumeratedEntityFilter

Render an enumerated filter for entities that displays a list of values to include in the results. These can be, for example, parties or answers to enumerated questions, like gender or language. The filter works for both single and multiple selection questions.

### Properties

- `filter`: The filter object
- `label`: The name of the filter, read to assistive technology as the name of the group of options
- `targets`: An array of target entities or rankings
- `onSet`: Called with how the user sets the filter, in place of setting it here
- Any valid attributes of a `<fieldset>` element

### Usage

```tsx
<EnumeratedEntityFilter {filter} label={filter.name} targets={candidates}/>
```

## Source

- Component: [apps/frontend/src/lib/components/entityFilters/enumerated/EnumeratedEntityFilter.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/entityFilters/enumerated/EnumeratedEntityFilter.svelte)
- Types: [apps/frontend/src/lib/components/entityFilters/enumerated/EnumeratedEntityFilter.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/entityFilters/enumerated/EnumeratedEntityFilter.type.ts)
