<!--
@component A template part that outputs the navigation menu for the Admin App for use in `Layout`.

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
  <NavItem onclick={closeMenu} icon="close" text="Close"/>
</AdminNav>
```
-->

<script lang="ts">
  import { nav, ProjectSelection } from 'virtual:openvaa/admin-extension-nav';
  import { ProjectChooser } from '#lib/admin/account/components/index.ts';
  import { getOfferedPageGroups, pageRoute } from '#lib/admin/features.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { pageProjectIdOrNull } from '#lib/contexts/utils/pageProject.ts';
  import { NavGroup, Navigation, NavItem } from '#lib/dynamic-components/navigation/index.ts';
  import { t as translateExtension } from '#lib/extension/translate.ts';
  import { ADMIN, ROUTE } from '#lib/routes/index.ts';
  import { page } from '$app/state';
  import { LanguageSelection } from '../languages';
  import type { AdminNavProps } from './AdminNav.type';

  let { onKeyboardFocusOut, ...restProps }: AdminNavProps = $props();

  const { navigation } = getLayoutContext();
  const ctx = getAdminContext();
  // `t` and `getRoute` are stable refs. `getRoute` is a `{ readonly current }` rune handle, NOT a store — the template calls `getRoute.current(...)`, never `$getRoute`.
  const { t, getRoute } = ctx;
  // `isAuthenticated` is a reactive accessor (CLAUDE.md Context Destructuring Rule); it MUST be read via ctx.X aliased through $derived, never destructured.
  const isAuthenticated = $derived(ctx.isAuthenticated);

  // The protected load's choices and the request's project from the root load.
  const projectChoices = $derived(page.data.projectChoices);
  const currentProjectId = $derived(pageProjectIdOrNull());
  // A downstream's project selection stands in place of the chooser, which is drawn only when there is another project to change to.
  const Selection = $derived(ProjectSelection ?? ((projectChoices?.length ?? 0) > 1 ? ProjectChooser : null));
  const navEntries = $derived(nav.filter((entry) => !entry.severalProjects || (projectChoices?.length ?? 0) > 1));
  // The URL names the project on the central host only; with a pinned project the Admin App's URLs carry none.
  const urlNamesProject = $derived(page.params.project !== undefined);

  // The page has no project, so no page of one can be opened from it.
  const onStartPage = $derived(page.route.id === ROUTE.AdminAppStart);
  const hasProject = $derived(!onStartPage && !(page.route.id === ROUTE.AdminAppUserSettings && !currentProjectId));
  const setupPending = $derived(page.data.setupPending ?? false);

  /**
   * The Admin home of a project, unprefixed by any locale: the link reloads the document, and the target project's locales may differ from this one's.
   */
  function hrefFor(projectId: string): string {
    return urlNamesProject ? `${ADMIN}/${projectId}` : ADMIN;
  }
</script>

{#snippet home()}
  <NavGroup>
    <NavItem href={getRoute.current('AdminAppHome')} icon="home" text={t('adminApp.common.home')} />
  </NavGroup>
{/snippet}

<Navigation {onKeyboardFocusOut} {...restProps}>
  <NavItem onclick={navigation.close} icon="close" text={t('common.closeMenu')} class="pt-16" id="drawerCloseButton" />

  {#if isAuthenticated && hasProject}
    {#if Selection && projectChoices && currentProjectId}
      <div class="pt-md px-16">
        <Selection projects={projectChoices} {currentProjectId} {hrefFor} />
      </div>
    {/if}
    {@render home()}
    {#each getOfferedPageGroups(page.data) as { group, titleKey, pages } (group)}
      <NavGroup title={t(titleKey)}>
        {#each pages as feature (feature.titleKey)}
          <NavItem
            href={getRoute.current(pageRoute(feature))}
            icon={feature.icon}
            text={t(feature.titleKey)}
            disabled={setupPending && !feature.beforeSetup}
            disabledReason={t('adminApp.setup.home.pending')} />
        {/each}
      </NavGroup>
    {/each}
    {#if navEntries.length > 0}
      <NavGroup>
        {#each navEntries as entry (entry.page)}
          <NavItem
            href={getRoute.current({ route: 'AdminAppExtension', extPage: entry.page, extRest: '' })}
            icon={entry.icon}
            text={translateExtension(entry.label)} />
        {/each}
      </NavGroup>
    {/if}
    {#if page.data.connectedProgramsEnabled}
      <NavGroup>
        <NavItem href={getRoute.current('AdminAppPrograms')} icon="share" text={t('adminApp.programs.list.title')} />
      </NavGroup>
    {/if}
  {:else if isAuthenticated && !onStartPage}
    {@render home()}
  {/if}

  {#if isAuthenticated}
    <NavGroup>
      <NavItem href={getRoute.current('AdminAppUserSettings')} icon="profile" text={t('adminApp.userSettings.title')} />
    </NavGroup>
  {:else}
    <NavGroup>
      <NavItem href={getRoute.current('AdminAppLogin')} icon="login" text={t('common.login')} />
    </NavGroup>
  {/if}

  <LanguageSelection />
</Navigation>
