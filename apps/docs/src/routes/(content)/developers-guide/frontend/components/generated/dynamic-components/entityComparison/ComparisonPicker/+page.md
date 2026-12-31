# ComparisonPicker

The entities that can be compared as small cards, with checkboxes that leave them out of the comparison and take them back.

The title says how many are compared, and stands where the text of the button that opened the comparison did, so a press on it closes the comparison as well. For the keyboard and assistive technology there is the close button.

### Dynamic component

This is a dynamic component, because it uses the tracking and messages of `AppContext` through its parts.

### Properties

- `entities`: The entities that can be compared, of one type and election.
- `leftOut`: The ids of the nominations left out of the comparison.
- `closeHref`: The address of what the closed comparison gives way to.
- `focusOnNav`: Whether the close button takes the focus after the navigation that opened the comparison. Default: `false`
- Any valid attributes of a `<section>` element

### Callbacks

- `onToggle`: Called with the id of a nomination when the user leaves it out or takes it back.
- `onOpen`: Called with an entity when the user presses its card.
- `onAdd`: Called when the user wants to add entities. Without it there is no button for that.

### Usage

```tsx
<ComparisonPicker {entities} {leftOut} closeHref={getRoute.current('Bookmarks')} onToggle={toggle} onOpen={open} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityComparison/ComparisonPicker.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/ComparisonPicker.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityComparison/ComparisonPicker.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/ComparisonPicker.type.ts)
