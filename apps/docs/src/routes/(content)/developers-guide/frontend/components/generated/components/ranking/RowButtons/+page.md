# RowButtons

The buttons at the end of a row of an ordered list, flush with the row's end: Move up, Move down and Remove. Each move button is disabled at its end of the list.

The buttons carry `data-move` or `data-remove` and `data-index`, by which `./rowControls.ts` finds them to move focus.

### Properties

See `RowButtons.type.ts`. Any valid attributes of a `<div>` element are passed to the root element.

### Usage

```tsx
<RowButtons {index} count={rows.length} names={{ up, down, remove }} onMove={(direction) => move(index, direction)} onRemove={() => remove(index)} />
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RowButtons.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RowButtons.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RowButtons.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RowButtons.type.ts)
