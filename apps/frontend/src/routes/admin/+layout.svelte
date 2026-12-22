<!--@component
# Admin app main layout

- Inits AdminContext
- Sets top bar settings
- Renders the `Layout` component for the Admin App, inside a wrapper that makes the app fill the window's width
- Shows the message that a sign-out could not be confirmed, while the context holds a failed one, and withdraws it on an entry route or when the session reads as gone
-->

<script lang="ts">
  import { Layout } from '#layouts/main/index.ts';
  import { Alert } from '#lib/components/alert/index.ts';
  import { initAdminContext } from '#lib/contexts/admin/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { AdminNav } from '#lib/dynamic-components/navigation/admin/index.ts';
  import { AdminTopBarActions } from '#lib/dynamic-components/topBarActions/index.ts';
  import { isEntryRoute } from '#lib/routes/index.ts';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Init Admin Context
  ////////////////////////////////////////////////////////////////////

  // `appType` is a rune handle from AdminContext (inherited from AppContext); `appType.set(...)` uses that handle's own `.set`.
  const ctx = initAdminContext();
  const { appType, t } = ctx;
  appType.set('admin');

  // The session's load does not run again on a link, so `isAuthenticated` can stay true after the session has gone. The gate sends a live session away from an entry route, so a request that reaches one found no session.
  $effect(() => {
    if (ctx.logoutFailed && (!ctx.isAuthenticated || isEntryRoute(page.route.id))) {
      ctx.clearLogoutFailure();
    }
  });

  ////////////////////////////////////////////////////////////////////
  // Layout and top bar
  ////////////////////////////////////////////////////////////////////

  const { navigation, topBarSettings } = getLayoutContext();
  topBarSettings.use({
    actions: {
      logout: 'show'
    }
  });

  const menuId = 'admin-app-menu';
  let isDrawerOpen = $state(false);
</script>

<div class="flex min-h-dvh w-full flex-col" data-testid="admin-shell">
  <Layout {menuId} bind:isDrawerOpen>
    {#snippet menu()}
      <AdminNav onKeyboardFocusOut={() => navigation.close?.()} id={menuId} hidden={!isDrawerOpen} />
    {/snippet}
    {#snippet actions()}
      <AdminTopBarActions />
    {/snippet}
    {@render children?.()}
  </Layout>
</div>
{#if ctx.logoutFailed}
  <Alert title={t('error.general')} icon="warning" onClose={ctx.clearLogoutFailure}>
    {t('common.logoutFailed')}
  </Alert>
{/if}
