# Menu

A menu that opens below a button: a few actions or links, or a choice of one.

### Properties

- `label`: What the menu is for, as its accessible name.
- `items`: The items, in order, each `{ id, text, icon?, href? }`.
- `selected`: The `id` of the item in effect, which makes the menu a choice of one with that item checked. Default: `undefined`
- `align`: Where the menu hangs below its button, `'start'`, `'center'` or `'end'`. Default: `'start'`
- Any valid attributes of a `<div>` element, given to the element around the button and the menu

### Snippet Props

- `trigger`: The button that opens the menu, which must be given all of the snippet's attributes.

### Callbacks

- `onSelect`: Called with the item pressed. A link is followed too.

### Accessibility

- Follows the WAI-ARIA menu button pattern. Opening moves the focus to the item in effect or the first one, the up and down arrows, `Home` and `End` move between the items, `Escape` closes the menu and gives the focus back to the button, and so does a press of an item. `Tab` closes it too.
- A press outside closes the menu.

### Usage

```tsx
<Menu {label} {items} selected={order} onSelect={({ id }) => (order = id)}>
  {#snippet trigger(attributes)}<Button text={label} {...attributes} />{/snippet}
</Menu>
```

## Source

- Component: [apps/frontend/src/lib/components/menu/Menu.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/menu/Menu.svelte)
- Types: [apps/frontend/src/lib/components/menu/Menu.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/menu/Menu.type.ts)
