<!--@component

# Admin protected layout

- Only displays children if user is authenticated with admin privileges
- Handles loading and error states
- Renders the view of the gate the server load reported (see `$lib/admin/gates`) in place of the page, and moves focus to it when it replaced another view without a navigation
- Asks the Admin App's own consent once, on the first protected page this layout mounts on: it queues `DataConsentPopup` for the Admin App when the administrator has a choice to make (`shouldShowAdminPrompt`: a provider is configured, no Global Privacy Control, `analytics.trackEvents` on, the consent mode `gated` and no `adminConsent` stored) and the live configuration gives the Admin App's prompt. A choice made in the voter app or the Contestant App does not answer it

-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { onMount } from 'svelte';
  import { ADMIN_GATE_VIEWS } from '$lib/admin/gates/adminGateViews';
  import { buildConsentPrompt } from '$lib/analytics/notice';
  import { ErrorMessage } from '$lib/components/errorMessage';
  import { Loading } from '$lib/components/loading';
  import { getAdminContext } from '$lib/contexts/admin';
  import { shouldShowAdminPrompt } from '$lib/contexts/app/tracking/sendPolicy';
  import { noticeConfigFor } from '$lib/dynamic-components/dataConsent';
  import { DataConsentPopup } from '$lib/dynamic-components/dataConsent/popup';
  import { GateOutlet } from '$lib/dynamic-components/gates';
  import type { Snippet } from 'svelte';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const adminCtx = getAdminContext();
  const { popupQueue, t } = adminCtx;

  ////////////////////////////////////////////////////////////////////
  // Consent prompt
  ////////////////////////////////////////////////////////////////////

  // Queued once on mount rather than reactively: a reactive queue re-pushes on every settings change, re-showing a dismissed prompt. analyticsPolicy and appSettings are reactive accessors — read via adminCtx.X, never destructure.
  onMount(() => {
    const policy = adminCtx.analyticsPolicy.current;
    if (
      shouldShowAdminPrompt(policy) &&
      buildConsentPrompt(noticeConfigFor('admin', policy, adminCtx.appSettings.survey)) !== undefined
    )
      popupQueue.push({ component: DataConsentPopup, props: { app: 'admin' } });
  });

  ////////////////////////////////////////////////////////////////////
  // Process data
  ////////////////////////////////////////////////////////////////////

  let error = $state<Error | undefined>();
  let ready = $state(false);

  $effect(() => {
    // Update admin context with user data
    if (data.userData) {
      adminCtx.userData = data.userData;
      ready = true;
    } else {
      error = new Error('No user data available');
      log.error('[Admin protected layout] Error: No user data available');
    }
  });
</script>

{#if error}
  <ErrorMessage message={t('adminApp.error.unauthorized')} />
{:else if !ready}
  <Loading />
{:else}
  <GateOutlet gate={data.gate} views={ADMIN_GATE_VIEWS}>
    {@render children?.()}
  </GateOutlet>
{/if}
