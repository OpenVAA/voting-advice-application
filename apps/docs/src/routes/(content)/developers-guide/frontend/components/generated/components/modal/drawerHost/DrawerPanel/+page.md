# DrawerPanel

# A panel of the app's drawer

One payload of `DrawerHost` with its close button, over the page or in a column. Used by `DrawerHost` only.

### Properties

- `level`: The payload the panel shows.
- `index`: The place of the payload among those open, `0` for the lowest.
- `isColumn`: Whether the panel stands in a column beside the page, rather than over the page.
- `isTop`: Whether the panel is on top. One that is not is `inert`.
- `isInView`: Whether a panel over the page is in view, rather than on its way in or out.
- `shape`: The payload's shape, which has no effect in a column.
- `attach`: An attachment put on the panel itself, without the shade it has over a lower one.

### Callbacks

- `onDismiss`: Called when the user presses the close button.
- `onError`: Called when the payload fails to render. It must not throw.

### Usage

```tsx
<DrawerPanel {level} {index} {isColumn} {isTop} {isInView} {shape} {onDismiss} {onError} />
```

## Source

- Component: [apps/frontend/src/lib/components/modal/drawerHost/DrawerPanel.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/modal/drawerHost/DrawerPanel.svelte)
- Types: [apps/frontend/src/lib/components/modal/drawerHost/DrawerPanel.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/modal/drawerHost/DrawerPanel.type.ts)
