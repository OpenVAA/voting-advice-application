# TextEntityFilter

Render a text filter for entities.

### Properties

- `filter`: The text filter object.
- `label`: The name of the filter, read to assistive technology as the name of the text field.
- `placeholder`: The placeholder text. Default: `t('entityFilters.text.placeholder')`
- `status`: What the text has led to, such as that nothing matches, read to assistive technology once the typing pauses. Show the same text on the page. `undefined` reads nothing.
- `variant`: The styling variant for the text field. Default: `'default'`
- `onSet`: Called with how the user sets the filter, in place of setting it here.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<TextEntityFilter {filter} label={filter.name}/>
```

## Source

- Component: [apps/frontend/src/lib/components/entityFilters/text/TextEntityFilter.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/entityFilters/text/TextEntityFilter.svelte)
- Types: [apps/frontend/src/lib/components/entityFilters/text/TextEntityFilter.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/entityFilters/text/TextEntityFilter.type.ts)
