<!--@component

# Admin protected layout

- Only displays children if user is authenticated with admin privileges
- Handles loading and error states
- Renders the view of the gate the server load reported (see `#lib/admin/gates`) in place of the page, and moves focus to it when it replaced another view without a navigation
- A request that names no project has no user data: the user's own settings, or the gate of a second factor the session owes, is rendered without any
- Mounts the unsaved-work guard (`#lib/admin/unsaved`), which asks before a navigation leaves a page that registered unsaved work

-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { ADMIN_GATE_VIEWS } from '#lib/admin/gates/adminGateViews.ts';
  import { UnsavedWorkGuard } from '#lib/admin/unsaved/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { GateOutlet } from '#lib/dynamic-components/gates/index.ts';
  import type { Snippet } from 'svelte';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const adminCtx = getAdminContext();
  const { t } = adminCtx;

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
    } else if (data.gate != null || !data.projectId) {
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
  <UnsavedWorkGuard />
{/if}
