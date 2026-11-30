# AdminNav

A template part that outputs the navigation menu for the Admin App for use in `Layout`.

### Dynamic component

- Accesses the `AdminContext`: `isAuthenticated` chooses the items, and `t` and `getRoute` build them.

### Items

- Signed in: the Admin home, the Admin App's tools and Privacy.
- Signed out: the login item and Privacy. The privacy page is open to every caller, so the menu of every Admin page links to it.

### Properties

- Any valid properties of a `Navigation` component.

### Usage

```tsx
<AdminNav>
  <NavItem onclick={closeMenu} icon="close" text="Close" />
</AdminNav>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.type.ts)
