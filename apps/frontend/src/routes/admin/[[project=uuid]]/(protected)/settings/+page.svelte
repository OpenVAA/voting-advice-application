<!--@component

# Admin settings

The project's settings on one page with one save: the groups the user may edit, folded, and a search. The group of the project's own settings also shows what only an administrator of its account changes, and the groups that open and close the apps say when the time the project's plan gives one has run out.
-->

<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { SuspendedNotice } from '#lib/admin/components/suspendedNotice/index.ts';
  import { SettingsForm } from '#lib/admin/settings/components/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { servedHref } from '#lib/i18n/routing.ts';
  import { page } from '$app/state';
  import type { SettingsReply } from '#lib/admin/settings/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: SettingsReply | null } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();

  const announcer = createLiveAnnouncer();

  /** The versions of the groups together, which change with every save. */
  const version = $derived(data.settings?.groups.map((group) => group.version).join('\n'));

  $effect(() => {
    if (form?.type !== 'saved') return;
    // The page's address may be in a language that the project no longer has.
    if ('routing' in form && form.routing)
      window.location.assign(withOutcome(servedHref(page.url.pathname, form.routing), 'saved'));
    else untrack(() => announcer.announce(t('adminApp.collections.editor.saved')));
  });

  let search = $state('');
  let openByHand = $state<Record<string, boolean>>({});

  /** Whether the page was loaded anew after a save. */
  let saved = $state(false);
  onMount(() => {
    saved = takeOutcome() === 'saved';
  });
</script>

<AdminPage title={t('adminApp.settings.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.settings.intro')}</p>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-settings-announcer">
      {announcer.message}
    </div>
    <StatusBanner
      tone="success"
      message={saved && !form ? t('adminApp.collections.editor.saved') : ''}
      data-testid="admin-settings-saved" />
    <SuspendedNotice />
    {#if data.settings}
      {#key version}
        <!-- bind: keep — search and openByHand are $state the page holds while the form is mounted again after a save -->
        <SettingsForm
          data={data.settings}
          {form}
          cancelHref={getRoute.current('AdminAppHome')}
          bind:search
          bind:openByHand />
      {/key}
    {/if}
  </div>
</AdminPage>
