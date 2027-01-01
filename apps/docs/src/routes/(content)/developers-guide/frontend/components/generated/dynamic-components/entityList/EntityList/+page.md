# EntityList

Show a list of possibly wrapped entities with pagination and defined actions.

### Dynamic component

This is a dynamic component, because it renders the dynamic `EntityCard` component.

### Properties

- `cards`: The properties for the `EntityCard`s to show. As many stay shown when only their order or scores change.
- `itemsPerPage`: The number of entities to display on each page of the list. @default `50`
- `currentId`: The id of the entity that is open beside the list, whose card is marked.
- `currentAction`: What a press on the card of the open entity does instead of opening it, such as a link to the page without it.
- `itemsTolerance`: The fraction of `itemsPerPage` that can be exceeded on the last page to prevent showing a short last page. @default `0.2`
- `compact`: Whether to list the entities in their `'compact'` cards, parted by lines, to pick from many. @default `false`
- `keepPages`: Whether the pages the user has loaded stay when other entities are listed, for a list that those picked leave one by one. @default `false`
- `scrollIntoView`: Whether to scroll loaded items into view. This may results in glitches when the list is contained in a modal. @default `true`
- Any valid attributes of a `<div>` element.

### Bindable properties

- `itemsShown`: The number of items currently shown in the list.

### Movement

When only the order of the cards changes, those in view slide to their new places. A card that enters or leaves the cards shown ranks below them, and slides in or out over the bottom of the screen. With reduced motion they change places at once.

### Accessibility

- After loading more items, focus moves to the first of them.

### Usage

```tsx
<h2>{itemsShown} candidates of {candidates.length}</h2>
<EntityList bind:itemsShown contents={candidates} actionCallBack={({id}) => getRoute.current({route: ROUTE.Candidate, id})}/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityList/EntityList.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityList/EntityList.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityList/EntityList.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityList/EntityList.type.ts)
