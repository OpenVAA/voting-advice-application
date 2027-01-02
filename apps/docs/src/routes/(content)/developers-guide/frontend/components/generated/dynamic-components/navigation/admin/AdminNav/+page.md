# AdminNav

A template part that outputs the navigation menu for the Admin App for use in `Layout`.

### Dynamic component

- Accesses the `AdminContext`, `page.data.disabledFeatures`, `page.data.permissions`, `page.data.projectChoices`, `page.data.projectId` and `page.data.setupPending`.
- Lists the pages in groups with headings, without those of a feature the project has disabled or that need a permission the admin lacks.
- Lists no page of a project on the start page, and on the user's own settings opened without a project: only the user's own settings, and from there the way home.
- While the project's setup waits for the user, disables the pages that are not open before it is done, and says why.
- Draws the project chooser above the pages for a caller with more than one project, unless a downstream registers its own project selection.
- Links to the programs that may act for the admin when `page.data.connectedProgramsEnabled` says the deployment allows them.
- Draws a downstream's navigation entries and project selection from `virtual:openvaa/admin-extension-nav`, never from the pages module, so no downstream page is in the bundle of a page that shows the navigation. An entry's label, a key of the downstream's `ext.` namespace, is translated by `$extension`'s `t`. An entry with `severalProjects` is drawn only when the project selection offers more than one project.
- Ends with a link to the user's own settings, for every signed-in user.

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
