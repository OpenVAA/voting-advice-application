<!--@component

# Contestant app main layout

- Inits ContestantContext
- Sets top bar settings: Log out is shown, except while an administrator acts as an entity
- Render the `Layout` component for the Contestant App
- Lets the Contestant App's pages open drawers, which `Layout` shows
- Queues the possible Contestant App notification
- Shows a maintenance page if the Contestant App is not accessible yet, except to an administrator acting as an entity, and except for the sign-in pages an administrator's link to a contestant leads through where the Admin App is served on another host
- Shows the message that a sign-out could not be confirmed, while the context holds a failed one, and withdraws it on an entry route or when the session reads as gone

### Settings

- `access.contestantApp`: Whether to show the Contestant App. An administrator acting as an entity is shown it either way.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { getContestantAppName } from '#contestant/utils/contestantAppName.ts';
  import { Layout, MaintenancePage } from '#layouts/main/index.ts';
  import { Alert } from '#lib/components/alert/index.ts';
  import { Notification } from '#lib/components/notification/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { ContestantFlow } from '#lib/contestantFlow/contestantFlow.svelte.ts';
  import { initContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { ContestantNav } from '#lib/dynamic-components/navigation/contestant/index.ts';
  import { ContestantTopBarActions } from '#lib/dynamic-components/topBarActions/index.ts';
  import { isEntryRoute, namesContestantPage, ROUTE } from '#lib/routes/index.ts';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get app context
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { appType, popupQueue, t } = ctx;
  // appSettings is a reactive accessor — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);
  const contestantAppName = $derived(getContestantAppName({ appSettings: ctx.appSettings, t }));

  ////////////////////////////////////////////////////////////////////
  // Init Candidate Context
  ////////////////////////////////////////////////////////////////////

  const contestantCtx = initContestantContext();
  appType.set('contestant');

  const flow = new ContestantFlow(contestantCtx);
  // The one forward the server cannot decide: an entry screen whose held code or link request is gone.
  $effect(() => {
    if (flow.forward) void flow.go(flow.forward, { replace: true });
  });

  // The session's load does not run again on a link, so `isAuthenticated` can stay true after the session has gone. The gate sends a live session away from an entry route, so a request that reaches one found no session.
  $effect(() => {
    if (contestantCtx.logoutFailed && (!contestantCtx.isAuthenticated || isEntryRoute(page.route.id))) {
      contestantCtx.clearLogoutFailure();
    }
  });

  ////////////////////////////////////////////////////////////////////
  // Popup management
  ////////////////////////////////////////////////////////////////////

  // onMount one-shot queue (NOT a reactive $effect), matching the voter layout. A reactive $effect re-queues on every appSettings change and, on a busy page, its repeated re-runs keep resetting downstream debounced effects: on a page that sets a password that leaves PasswordValidator's 200ms debounce (cleared on each re-run) unsettled, so the password never reads as valid.
  onMount(() => {
    if (!appSettings.access.contestantApp) return;
    // Show possible notification
    if (appSettings.notifications.contestantApp?.show)
      popupQueue.push({
        component: Notification,
        props: { data: appSettings.notifications.contestantApp }
      });
  });

  ////////////////////////////////////////////////////////////////////
  // Layout and top bar
  ////////////////////////////////////////////////////////////////////

  const { navigation, useTopBar } = getLayoutContext();

  /** Whether an administrator acts as an entity, which the protected server load alone decides. A boolean, so the top bar is set again only when it changes. */
  const isActAs = $derived(!!page.data.actAs);

  // This layout is the only writer of the top bar's Log out in the Contestant App: a child's overlay would lose to this one on a cold load.
  $effect(() => {
    const actAs = isActAs;
    useTopBar({
      actions: {
        logout: actAs ? ('hide' as const) : ('show' as const)
      }
    });
  });

  /** Whether this is a sign-in page reached from a link to one contestant's page, on a host where administrators sign in to act as a contestant. Anyone else who signs in this way meets the maintenance page after it. */
  const isAdminSignIn = $derived(
    !!page.data.adminsSignInHere &&
      (page.route.id === ROUTE.ContestantAppLogin || page.route.id === ROUTE.ContestantAppLoginEmail) &&
      namesContestantPage(page.url.searchParams.get('redirectTo'))
  );

  const menuId = 'contestant-app-menu';
  let isMenuOpen = $state(false);
</script>

{#if !appSettings.access.contestantApp && !page.data.actAs && !isAdminSignIn}
  <MaintenancePage
    reason="closed"
    title={t('dynamic.contestantAppNotAccessible.title', { contestantAppName })}
    content={t('dynamic.contestantAppNotAccessible.content', { contestantAppName })} />
{:else}
  <Layout {menuId} drawers bind:isMenuOpen>
    {#snippet menu()}
      <ContestantNav onKeyboardFocusOut={() => navigation.close?.()} id={menuId} hidden={!isMenuOpen} />
    {/snippet}
    {#snippet actions()}
      <ContestantTopBarActions />
    {/snippet}
    {@render children?.()}
  </Layout>

  {#if contestantCtx.logoutFailed}
    <Alert title={t('error.general')} icon="warning" onClose={contestantCtx.clearLogoutFailure}>
      {t('common.logoutFailed')}
    </Alert>
  {/if}
{/if}
