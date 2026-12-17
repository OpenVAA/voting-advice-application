# RankNumber

A rank number, aligned to the end of a cell as wide as the largest rank `max`, so every number column has one width however many digits a rank has. Without `rank` it is an empty cell of that width.

The number is hidden from assistive technology, so the consumer must state the rank another way: in the name of the row's controls, or in visually hidden text.

### Properties

- `rank`: The rank to show. @default undefined
- `max`: The largest rank in the column, which sets the cell's width.
- Any valid attributes of a `<span>` element.

### Usage

```tsx
<RankNumber rank={2} max={12} />
```

## Source

- Component: [apps/frontend/src/lib/components/ranking/RankNumber.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankNumber.svelte)
- Types: [apps/frontend/src/lib/components/ranking/RankNumber.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/ranking/RankNumber.type.ts)
