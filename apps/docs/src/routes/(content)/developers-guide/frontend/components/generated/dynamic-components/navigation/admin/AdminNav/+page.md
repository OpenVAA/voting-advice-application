# AdminNav

A template part that outputs the navigation menu for the Admin App for use in `Layout`.

### Dynamic component

- Accesses the `AdminContext`, `page.data.disabledFeatures`, `page.data.permissions`, `page.data.projectChoices` and `page.data.projectId`.
- Lists the pages in groups with headings, without those of a feature the project has disabled or that need a permission the admin lacks.
- Lists no page on the start page, whose user has no project yet.
- Links to the programs that may act for the admin when `page.data.connectedProgramsEnabled` says the deployment allows them.
- Draws a downstream's navigation entries and project selection from `virtual:openvaa/admin-extension-nav`, never from the pages module, so no downstream page is in the bundle of a page that shows the navigation. An entry's label, a key of the downstream's `ext.` namespace, is translated by `$extension`'s `t`. An entry with `severalProjects` is drawn only when the project selection offers more than one project.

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
