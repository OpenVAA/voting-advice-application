# TopMatches

# Top matches

The voter's best matches, drawn one below another or in a single row. When the ranking changes, a match that stays moves to its new place, one that enters slides in from beyond the right edge and one that drops out slides away over it. With reduced motion they change at once.

### Properties

- `matches`: The matches to list, best first.
- `layout`: `'list'` for one row for each match with its rank and name, or `'row'` for all of them side by side. Default: `'list'`
- `showScore`: Whether the match scores are shown. Default: `true`
- `onOpenEntity`: Called with the match the voter activated.
- `caption`: Replaces the text below the score in the `'row'` layout. By default that is the entity's short name, and only when an image is shown, as the avatar already shows the short name otherwise.
- Any valid attributes of an `<ol>` element.

### Accessibility

- Each match's button is named by its rank, name and score, in both layouts.
- There is no live region: a change in the ranking is not announced.

### Usage

```tsx
<TopMatches matches={top} layout="row" onOpenEntity={(match) => (previewEntity = match)} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/resultsPreview/TopMatches.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/resultsPreview/TopMatches.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/resultsPreview/TopMatches.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/resultsPreview/TopMatches.type.ts)
