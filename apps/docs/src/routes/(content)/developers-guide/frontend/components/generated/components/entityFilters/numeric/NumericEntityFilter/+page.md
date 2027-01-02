# NumericEntityFilter

Render a numeric filter for entities.

### Properties

- `filter`: The filter object
- `label`: The name of the filter, read to assistive technology as the name of the group of controls
- `targets`: An array of target entities or rankings
- `onSet`: Called with how the user sets the filter, in place of setting it here
- Any valid attributes of a `<fieldset>` element

### Usage

```tsx
<NumericEntityFilter {filter} label={filter.name} targets={candidates}/>
```

## Source

- Component: [apps/frontend/src/lib/components/entityFilters/numeric/NumericEntityFilter.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/entityFilters/numeric/NumericEntityFilter.svelte)
- Types: [apps/frontend/src/lib/components/entityFilters/numeric/NumericEntityFilter.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/entityFilters/numeric/NumericEntityFilter.type.ts)
