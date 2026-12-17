# AdminTopBarActions

# Admin top-bar actions

The Admin App's actions in the header: Log out, feedback, help, return and cancel. Each follows the page's top-bar settings. Log out is shown to a signed-in user, read from the session the app's outermost load provides; the Admin App's sign-out goes to its login itself.

### Dynamic component

Accesses `AppContext`, `LayoutContext` and `AdminContext`.

### Usage

```tsx
<Layout {menuId}>
  {#snippet actions()}
    <AdminTopBarActions />
  {/snippet}
</Layout>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/topBarActions/AdminTopBarActions.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/topBarActions/AdminTopBarActions.svelte)
