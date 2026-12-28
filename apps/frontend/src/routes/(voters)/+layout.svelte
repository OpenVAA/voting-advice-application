<!--@component

# Voter app main layout

- Inits VoterContext
- Sets top bar settings
- Render the `Layout` component for the Voter App
- Mounts the Voter App's `DrawerHost`
- Queues the possible Voter App notification
- Queues the data consent popup while the voter has a choice to make, again if a research tracking id arrives that the given consent does not cover
- Renders the popup that asks whether to save the voter's answers (`AnswerSavingPopup`)
- Shows a maintenance page while the project is closed for voters
- Puts the link-preview tags in the page head on every Voter App page, the maintenance page included (`OpenGraphTags`)

### Settings

- `projectClosed`: Shows the maintenance page in place of the Voter App while the project is closed for voters.
- `analytics.trackEvents`: Affects whether the data consent popup is shown, through `shouldShowVoterPrompt` with the analytics projection, the Global Privacy Control signal and the consent that applies (`ctx.analyticsPolicy.current`).
- `header.showHelp`: Whether the help button is shown in the header.
- `header.showFeedback`: Whether the feedback button is shown in the header.
- `header.showShare`: Whether the share button is shown in the header.
- `notifications.voterApp`: The possible notification popup to show.
-->

<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Layout, MaintenancePage } from '#layouts/main/index.ts';
  import { DrawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { Notification } from '#lib/components/notification/index.ts';
  import { shouldShowVoterPrompt } from '#lib/contexts/app/tracking/sendPolicy.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { initVoterContext } from '#lib/contexts/voter/index.ts';
  import { AnswerSavingPopup } from '#lib/dynamic-components/answerSaving/index.ts';
  import { DataConsentPopup } from '#lib/dynamic-components/dataConsent/popup/index.ts';
  import { VoterNav } from '#lib/dynamic-components/navigation/voter/index.ts';
  import { OpenGraphTags } from '#lib/dynamic-components/openGraphTags/index.ts';
  import { VoterTopBarActions } from '#lib/dynamic-components/topBarActions/index.ts';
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
    const share = appSettings.header.showShare;
    useTopBar({
      actions: {
        feedback: feedback ? ('show' as const) : ('hide' as const),
        help: help ? ('show' as const) : ('hide' as const),
        share: share ? ('show' as const) : ('hide' as const)
      }
    });
  });

  ////////////////////////////////////////////////////////////////////
  // Popup management
  ////////////////////////////////////////////////////////////////////

  // Queued once on mount rather than reactively: a reactive queue re-pushes on every settings change, re-showing a dismissed popup.
  onMount(() => {
    if (appSettings.projectClosed) return;
    if (appSettings.notifications.voterApp?.show) {
      popupQueue.push({
        component: Notification,
        props: { data: appSettings.notifications.voterApp }
      });
    }
  });

  // Ask for event tracking consent when the send policy says the voter has a choice to make and has not made it. This follows the policy after mount, because the root layout applies the tab's research tracking id only after this layout has mounted, and a consent that does not cover it no longer applies then. A closed prompt always leaves a choice, so it is not shown again.
  let consentPromptQueued = false;
  $effect(() => {
    const hasChoiceToMake = shouldShowVoterPrompt({
      ...ctx.analyticsPolicy.current,
      voterAppAccessible: !appSettings.projectClosed
    });
    if (!hasChoiceToMake || consentPromptQueued) return;
    consentPromptQueued = true;
    // `push` reads the queue, which must not become a dependency.
    untrack(() =>
      popupQueue.push({
        component: DataConsentPopup,
        onClose: () => {
          consentPromptQueued = false;
        }
      })
    );
  });

  const menuId = 'voter-app-menu';
  let { children }: { children: Snippet } = $props();
  let isDrawerOpen = $state(false);
</script>

<OpenGraphTags />

{#if !appSettings.projectClosed}
  <Layout {menuId} bind:isDrawerOpen>
    {#snippet menu()}
      <VoterNav onKeyboardFocusOut={() => navigation.close?.()} id={menuId} hidden={!isDrawerOpen} />
    {/snippet}
    {#snippet actions()}
      <VoterTopBarActions />
      <AnswerSavingPopup />
    {/snippet}
    {@render children?.()}
  </Layout>

  <!-- The voter app's single drawer. Mounted below `initVoterContext()`, so hosted content resolves the voter and filter contexts itself. -->
  <DrawerHost />
{:else}
  <MaintenancePage
    reason="closed"
    title={t('dynamic.voterAppNotAccessible.title')}
    content={t('dynamic.voterAppNotAccessible.content')} />
{/if}
