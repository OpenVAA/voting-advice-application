# VoterTopBarActions

# Voter top-bar actions

The Voter App's actions in the header: the video transcript toggle, feedback, share, help, the links to the bookmarks and the results, return and cancel. Each follows the page's top-bar settings.

### Dynamic component

Accesses `AppContext`, `LayoutContext` and `VoterContext`.

### Usage

```tsx
<Layout {menuId}>
  {#snippet actions()}
    <VoterTopBarActions />
  {/snippet}
</Layout>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/topBarActions/VoterTopBarActions.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/topBarActions/VoterTopBarActions.svelte)
