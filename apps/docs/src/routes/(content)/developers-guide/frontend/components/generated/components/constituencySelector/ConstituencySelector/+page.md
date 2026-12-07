# ConstituencySelector

Display constituency selection inputs for elections.

If any of the `ConstituencyGroup`s for the `Election`s are shared, only a single selector will be shown for them. Also, if any `ConstituencyGroup`s are completely subsumed by another, only the selector for the child group will be shown and the selected parent will be implied. With `combineElections` set to `false`, each `Election` has a selector of its own instead, and a selection in one never changes another.

### Properties

- `elections`: The `Election`s for which to show the `Constituency`s.
- `disableSorting`: If `true`, the `Constituency`s are not ordered alphabetically. Default: `false`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. Default: `false`
- `selected`: Bindable value for the `Id`s of the selected `Constituency`s organized by `Election`.
- `combineElections`: If `false`, each `Election` has a section of its own, headed by its name when there are several, also where two `Election`s share a `ConstituencyGroup` or one's group is implied by another's, and what is selected for one `Election` is never selected for another. Not read with `useSingleGroup`. Default: `true`
- `useSingleGroup`: If specified, only this group is offered for selection. With several `Election`s the `Constituency` of each is implied from the one picked; with a single `Election` the picked `Constituency` is passed on as it is, whether or not that election is held in it. Only meaningful when there are multiple `Election`s whose `ConstituencyGroup` hierarchies overlap only partially. To be used when the `elections.startFromConstituencyGroup` setting is set.
- `selectionComplete`: A utility bindable value which is `true` when a selection has been made for each `Election` or for the single group if `useSingleGroup` is set.
- `onChange`: Callback triggered when the selection changes.
- Any valid attributes of a `<div>` element

### Usage

```tsx
<ConstituencySelector
  elections={ctx.dataRoot.elections}
  bind:selected
  bind:selectionComplete
  onChange={(sel) => console.info('Selected', sel)} />
```

## Source

- Component: [apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.svelte)
- Types: [apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.type.ts)
