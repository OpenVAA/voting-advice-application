# ContestantTopBarActions

# Contestant top-bar actions

The Contestant App's actions in the header: the video transcript toggle, Log out, feedback, help, return and cancel. Each follows the page's top-bar settings. Log out is shown to a signed-in user, read from the session the app's outermost load provides, and warns of what is left undone before it signs out.

### Dynamic component

Accesses `AppContext`, `LayoutContext` and `ContestantContext`.

### Usage

```tsx
<Layout {menuId}>
  {#snippet actions()}
    <ContestantTopBarActions />
  {/snippet}
</Layout>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/topBarActions/ContestantTopBarActions.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/topBarActions/ContestantTopBarActions.svelte)
