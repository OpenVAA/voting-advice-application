<!--
@component A template part that outputs the navigation menu for the Admin App for use in `Layout`.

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
  <NavItem onclick={closeMenu} icon="close" text="Close"/>
</AdminNav>
```
-->

<script lang="ts">
  import { getAdminContext } from '$lib/contexts/admin';
  import { getLayoutContext } from '$lib/contexts/layout';
  import { NavGroup, Navigation, NavItem } from '$lib/dynamic-components/navigation';
  import { LanguageSelection } from '../languages';
  import type { AdminNavProps } from './AdminNav.type';

  let { onKeyboardFocusOut, ...restProps }: AdminNavProps = $props();

  const { navigation } = getLayoutContext();
  const ctx = getAdminContext();
  // `t` and `getRoute` are stable refs. `getRoute` is a `{ readonly current }` rune handle, NOT a store — the template calls `getRoute.current(...)`, never `$getRoute`.
  const { t, getRoute } = ctx;
  // `isAuthenticated` is a reactive accessor (CLAUDE.md Context Destructuring Rule); it MUST be read via ctx.X aliased through $derived, never destructured.
  const isAuthenticated = $derived(ctx.isAuthenticated);
</script>

<Navigation {onKeyboardFocusOut} {...restProps}>
  <NavItem onclick={navigation.close} icon="close" text={t('common.closeMenu')} class="pt-16" id="drawerCloseButton" />

  {#if isAuthenticated}
    <NavGroup>
      <!-- TODO: i18n the Jobs Monitoring text -->
      <NavItem href={getRoute.current('AdminAppHome')} icon="home" text={t('adminApp.common.home')} />
      <NavItem href={getRoute.current('AdminAppJobs')} icon="list" text="Jobs Monitoring" />
      <NavItem
        href={getRoute.current('AdminAppFactorAnalysis')}
        icon="create"
        text={t('adminApp.factorAnalysis.title')} />
      <NavItem href={getRoute.current('AdminAppQuestionInfo')} icon="create" text={t('adminApp.questionInfo.title')} />
      <NavItem
        href={getRoute.current('AdminAppArgumentCondensation')}
        icon="create"
        text={t('adminApp.argumentCondensation.title')} />
      <NavItem
        href={getRoute.current('AdminAppPrivacy')}
        icon="privacy"
        text={t('privacy.notice.page.title')}
        data-testid="admin-nav-privacy" />
    </NavGroup>
  {:else}
    <NavGroup>
      <NavItem href={getRoute.current('AdminAppLogin')} icon="login" text={t('common.login')} />
      <NavItem
        href={getRoute.current('AdminAppPrivacy')}
        icon="privacy"
        text={t('privacy.notice.page.title')}
        data-testid="admin-nav-privacy" />
    </NavGroup>
  {/if}

  <LanguageSelection />
</Navigation>
