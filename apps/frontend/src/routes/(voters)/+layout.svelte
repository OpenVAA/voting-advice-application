<!--@component

# Voter app main layout

- Inits VoterContext
- Sets top bar settings
- Render the `Layout` component for the Voter App
- Lets the Voter App's pages open drawers, which `Layout` shows
- Queues the possible Voter App notification
- Queues the data consent popup while the voter has a choice to make, again if a research tracking id arrives that the given consent does not cover
- Renders the popup that asks whether to save the voter's answers (`AnswerSavingPopup`)
- Shows a maintenance page while the view controller says so: the project is closed for voters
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
  import { Notification } from '#lib/components/notification/index.ts';
  import { shouldShowVoterPrompt } from '#lib/contexts/app/tracking/sendPolicy.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { initVoterContext } from '#lib/contexts/voter/index.ts';
  import { AnswerSavingPopup } from '#lib/dynamic-components/answerSaving/index.ts';
  import { ClearAnswersModal } from '#lib/dynamic-components/clearAnswers/index.ts';
  import { DataConsentPopup } from '#lib/dynamic-components/dataConsent/popup/index.ts';
  import { VoterNav } from '#lib/dynamic-components/navigation/voter/index.ts';
  import { OpenGraphTags } from '#lib/dynamic-components/openGraphTags/index.ts';
  import { SavedAnswersPopup } from '#lib/dynamic-components/savedAnswers/index.ts';
  import { VoterTopBarActions } from '#lib/dynamic-components/topBarActions/index.ts';
  import { storedVoterData } from '#lib/privacy/index.ts';
  import { VOTER_LOCATED } from '#lib/routes/index.ts';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';

  ////////////////////////////////////////////////////////////////////
  // Init Voter Context
  ////////////////////////////////////////////////////////////////////

  // appSettings is a reactive accessor — read via `ctx.appSettings`; destructuring it captures one value at init and stops updating.
  const ctx = initVoterContext();

  // An address made earlier may name the selection: it is kept for the visit and taken out of the address.
  afterNavigate(() => void ctx.flow.keepNamedSelection());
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

  // Tell a returning voter that their earlier answers are in use: once in a tab, and not on the pages that already use the answers. Mounted after the effect above, so it queues behind the consent prompt.
  const hasVisited = storedVoterData('hasVisited', false, { persistDefault: false });
  onMount(() => {
    const isFirstLoad = !hasVisited.current;
    hasVisited.set(true);
    const isLocated = !!page.route.id?.startsWith(VOTER_LOCATED);
    if (!isFirstLoad || isLocated || appSettings.projectClosed || !Object.keys(ctx.answers.answers).length) return;
    popupQueue.push({ component: SavedAnswersPopup, props: { voterContext: ctx, onClear: clearAnswers } });
  });

  const menuId = 'voter-app-menu';
  let { children }: { children: Snippet } = $props();
  let isMenuOpen = $state(false);

  let clearAnswersModal: ClearAnswersModal | undefined = $state();

  /** Clear the answers at once, or ask first when there are bookmarks that could be cleared too. */
  function clearAnswers(): void {
    if (ctx.bookmarks.items.length) clearAnswersModal?.openModal();
    else ctx.resetVoterData();
  }
</script>

<OpenGraphTags />

{#if ctx.flow.resolution.view !== 'maintenance'}
  <Layout {menuId} drawers bind:isMenuOpen>
    {#snippet menu()}
      <VoterNav
        onClearAnswers={clearAnswers}
        onKeyboardFocusOut={() => navigation.close?.()}
        id={menuId}
        hidden={!isMenuOpen} />
    {/snippet}
    {#snippet actions()}
      <VoterTopBarActions />
      <AnswerSavingPopup />
    {/snippet}
    {@render children?.()}
  </Layout>

  <ClearAnswersModal bind:this={clearAnswersModal} />
{:else}
  <MaintenancePage
    reason="closed"
    title={t('dynamic.voterAppNotAccessible.title')}
    content={t('dynamic.voterAppNotAccessible.content')} />
{/if}
