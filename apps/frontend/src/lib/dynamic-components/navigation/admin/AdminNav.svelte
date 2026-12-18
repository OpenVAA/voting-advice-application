<!--
@component A template part that outputs the navigation menu for the Admin App for use in `Layout`.

### Dynamic component

- Accesses the `AdminContext`, `page.data.projectChoices` and `page.data.projectId`.
- Draws a downstream's navigation entries and project selection from `virtual:openvaa/admin-extension-nav`, never from the pages module, so no downstream page is in the bundle of a page that shows the navigation.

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
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { NavGroup, Navigation, NavItem } from '#lib/dynamic-components/navigation/index.ts';
  import { ADMIN } from '#lib/routes/index.ts';
  import { page } from '$app/state';
  import { LanguageSelection } from '../languages';
  import type { ProjectChoice } from '#lib/extension/types.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { AdminNavProps } from './AdminNav.type';

  let { onKeyboardFocusOut, ...restProps }: AdminNavProps = $props();

  const { navigation } = getLayoutContext();
  const ctx = getAdminContext();
  // `t` and `getRoute` are stable refs. `getRoute` is a `{ readonly current }` rune handle, NOT a store — the template calls `getRoute.current(...)`, never `$getRoute`.
  const { t, getRoute } = ctx;
  // `isAuthenticated` is a reactive accessor (CLAUDE.md Context Destructuring Rule); it MUST be read via ctx.X aliased through $derived, never destructured.
  const isAuthenticated = $derived(ctx.isAuthenticated);

  // The protected load's choices, present only while a project selection is registered, and the request's project from the root load.
  const projectChoices = $derived(page.data.projectChoices as ReadonlyArray<ProjectChoice> | null | undefined);
  const currentProjectId = $derived(page.data.projectId as string | null | undefined);
  // The URL names the project on the central host only; with a pinned project the Admin App's URLs carry none.
  const urlNamesProject = $derived(page.params.project !== undefined);

  /**
   * The Admin home of a project, unprefixed by any locale: the link reloads the document, and the target project's locales may differ from this one's.
   */
  function hrefFor(projectId: string): string {
    return urlNamesProject ? `${ADMIN}/${projectId}` : ADMIN;
  }

  /**
   * A downstream entry's label, which is a key of its own `ext.` message namespace.
   */
  function label(key: string): string {
    // reason: an `ext.` key is not a `TranslationKey`; `t` answers a key it does not know with the key itself.
    return t(key as TranslationKey);
  }
</script>

<Navigation {onKeyboardFocusOut} {...restProps}>
  <NavItem onclick={navigation.close} icon="close" text={t('common.closeMenu')} class="pt-16" id="drawerCloseButton" />

  {#if isAuthenticated}
    {#if ProjectSelection && projectChoices && currentProjectId}
      <div class="pt-md px-16">
        <ProjectSelection projects={projectChoices} {currentProjectId} {hrefFor} />
      </div>
    {/if}
    <NavGroup>
      <NavItem href={getRoute.current('AdminAppHome')} icon="home" text={t('adminApp.common.home')} />
      <NavItem href={getRoute.current('AdminAppContestants')} icon="list" text={t('adminApp.contestants.title')} />
      <NavItem href={getRoute.current('AdminAppPendingTasks')} icon="list" text={t('adminApp.pendingTasks.title')} />
      <NavItem href={getRoute.current('AdminAppSupport')} icon="feedback" text={t('adminApp.support.title')} />
      <NavItem href={getRoute.current('AdminAppQuestions')} icon="list" text={t('adminApp.questions.title')} />
      <NavItem href={getRoute.current('AdminAppJobs')} icon="list" text={t('adminApp.jobs.title')} />
      <NavItem href={getRoute.current('AdminAppQuestionInfo')} icon="create" text={t('adminApp.questionInfo.title')} />
      <NavItem
        href={getRoute.current('AdminAppArgumentCondensation')}
        icon="create"
        text={t('adminApp.argumentCondensation.title')} />
      {#each nav as entry (entry.page)}
        <NavItem
          href={getRoute.current({ route: 'AdminAppExtension', extPage: entry.page, extRest: '' })}
          icon={entry.icon}
          text={label(entry.label)} />
      {/each}
    </NavGroup>
  {:else}
    <NavGroup>
      <NavItem href={getRoute.current('AdminAppLogin')} icon="login" text={t('common.login')} />
    </NavGroup>
  {/if}

  <LanguageSelection />
</Navigation>
