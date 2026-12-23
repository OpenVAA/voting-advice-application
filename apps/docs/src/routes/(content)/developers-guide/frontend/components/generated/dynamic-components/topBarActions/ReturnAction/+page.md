# ReturnAction

# Return action

The top-bar button that leaves the current page, shown while the page's `return` action is on. It runs the page's own return callback, or else goes to the app's home.

### Properties

- `home`: The address of the app's home, where the button goes when the page sets no callback.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Usage

```tsx
<ReturnAction home={getRoute.current('Home')} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/topBarActions/ReturnAction.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/topBarActions/ReturnAction.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/topBarActions/ReturnAction.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/topBarActions/ReturnAction.type.ts)
