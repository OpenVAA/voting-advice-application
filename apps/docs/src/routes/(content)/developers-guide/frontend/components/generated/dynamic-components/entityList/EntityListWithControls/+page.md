# EntityListWithControls

Compound component combining search + filter controls with an `EntityList` in a fixed layout. Uses pure `$derived` computations bridged to `FilterGroup.onChange` via the version counter provided by `filterContext` — NOT an `$effect` + `filterGroup.onChange` + `updateFilters` chain, which is circular and breaks.

### Properties

- `entities`: Array of possibly-wrapped entities to display.
- `filterGroup`: optional override for the active `FilterGroup`. When
  omitted, pulls from `filterContext.filterGroup`.
- `searchProperty`: property used by the search filter. @default `'name'`
- `itemsPerPage` / `itemsTolerance` / `scrollIntoView` / `currentId` / `currentAction`: forwarded to the
  nested `<EntityList>`.
- `listId`: The id of the nested `<EntityList>`'s element.
- `onSetFilter` / `onResetFilters` / `onSearch`: Called when the user sets a filter, resets them all or searches the list, in place of doing it here.
- Any valid attributes of a `<div>` element.

### Tracking events

Those of `filtersDrawer`:

- `filters_reset`
- `filters_active` with `count`, the number of currently active filters

### Reactivity bridge

This component reads `fctx.version` inside its `$derived` so that any filter-rule mutation (which fires `FilterGroup.onChange` and bumps `fctx.version` via the `filterContext` `$effect`) re-runs the filter computation. `textSearch` does the same for the search filter, which is local to the component. See `helpers.ts` for the pure `computeFiltered` / `countActiveFilters` functions consumed here.

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityList/EntityListWithControls.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityList/EntityListWithControls.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityList/EntityListWithControls.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityList/EntityListWithControls.type.ts)
