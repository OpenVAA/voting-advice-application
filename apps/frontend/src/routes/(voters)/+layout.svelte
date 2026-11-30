<!--@component

# Voter app main layout

- Inits VoterContext
- Sets top bar settings
- Render the `Layout` component for the Voter App
- Mounts the Voter App's `DrawerHost`
- Queues the possible Voter App notification
- Queues the data consent popup if necessary
- Shows a maintenance page if the Voter App is not accessible yet

### Settings

- `access.voterApp`: Whether to show the Voter App.
- `analytics.trackEvents`: Affects whether the data consent popup is shown. It is queued when the send policy says the voter has a choice to make (`shouldShowVoterPrompt` with the analytics projection, the Global Privacy Control signal, the voter app's openness and the stored consent choice, all from `ctx.analyticsPolicy.current`) and the live configuration gives a voter prompt (`buildConsentPrompt`), which it does not without notice facts.
- `header.showHelp`: Whether the help button is shown in the header.
- `header.showFeedback`: Whether the feedback button is shown in the header.
- `notifications.voterApp`: The possible notification popup to show.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { Layout, MaintenancePage } from '$layouts/main';
  import { buildConsentPrompt } from '$lib/analytics/notice';
  import { DrawerHost } from '$lib/components/modal/drawerHost';
  import { Notification } from '$lib/components/notification';
  import { shouldShowVoterPrompt } from '$lib/contexts/app/tracking/sendPolicy';
  import { getLayoutContext } from '$lib/contexts/layout';
  import { initVoterContext } from '$lib/contexts/voter';
  import { noticeConfigFor } from '$lib/dynamic-components/dataConsent';
  import { DataConsentPopup } from '$lib/dynamic-components/dataConsent/popup';
  import { VoterNav } from '$lib/dynamic-components/navigation/voter/';
  import type { Snippet } from 'svelte';

  ////////////////////////////////////////////////////////////////////
  // Init Voter Context
  ////////////////////////////////////////////////////////////////////

  // appSettings is a reactive accessor — read via `ctx.appSettings`; destructuring it captures one value at init and stops updating.
  const ctx = initVoterContext();
  const { appType, popupQueue, t } = ctx;
  const appSettings = $derived(ctx.appSettings);
  appType.set('voter');

  ////////////////////////////////////////////////////////////////////
  // Layout
  ////////////////////////////////////////////////////////////////////

  const { navigation, useTopBar } = getLayoutContext();

  $effect(() => {
    // Reactive reads — these register the OUTER $effect's dependencies.
    const feedback = appSettings.header.showFeedback;
    const help = appSettings.header.showHelp;
    useTopBar({
      actions: {
        feedback: feedback ? ('show' as const) : ('hide' as const),
        help: help ? ('show' as const) : ('hide' as const)
      }
    });
  });

  ////////////////////////////////////////////////////////////////////
  // Popup management
  ////////////////////////////////////////////////////////////////////

  // Queued once on mount rather than reactively: a reactive queue re-pushes on every settings change, re-showing a dismissed popup.
  onMount(() => {
    if (!appSettings.access.voterApp) return;
    if (appSettings.notifications.voterApp?.show) {
      popupQueue.push({
        component: Notification,
        props: { data: appSettings.notifications.voterApp }
      });
    }
    // Ask for consent when the voter has a choice to make and the live configuration gives the prompt that asks it
    const policy = ctx.analyticsPolicy.current;
    if (
      shouldShowVoterPrompt(policy) &&
      buildConsentPrompt(noticeConfigFor('voter', policy, appSettings.survey)) !== undefined
    )
      popupQueue.push({ component: DataConsentPopup });
  });

  const menuId = 'voter-app-menu';
  let { children }: { children: Snippet } = $props();
  let isDrawerOpen = $state(false);
</script>

{#if appSettings.access.voterApp}
  <Layout {menuId} bind:isDrawerOpen>
    {#snippet menu()}
      <VoterNav onKeyboardFocusOut={() => navigation.close?.()} id={menuId} hidden={!isDrawerOpen} />
    {/snippet}
    {@render children?.()}
  </Layout>

  <!-- The voter app's single drawer. Mounted below `initVoterContext()`, so hosted content resolves the voter and filter contexts itself. -->
  <DrawerHost />
{:else}
  <MaintenancePage
    title={t('dynamic.voterAppNotAccessible.title')}
    content={t('dynamic.voterAppNotAccessible.content')} />
{/if}
