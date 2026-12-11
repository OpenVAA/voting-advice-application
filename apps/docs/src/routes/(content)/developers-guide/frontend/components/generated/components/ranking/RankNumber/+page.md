# RankNumber

A rank number, aligned to the end of a cell as wide as the largest rank `max`, so every number column has one width however many digits a rank has. Without `n` it is an empty cell of that width.

The number is hidden from assistive technology: the rank is part of the name of the row's controls.

### Properties

- `n`: The rank to show. @default undefined
- `max`: The largest rank in the column, which sets the cell's width.
- Any valid attributes of a `<span>` element.

### Usage

```tsx
<RankNumber n={2} max={12} />
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankNumber.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankNumber.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankNumber.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankNumber.type.ts)
