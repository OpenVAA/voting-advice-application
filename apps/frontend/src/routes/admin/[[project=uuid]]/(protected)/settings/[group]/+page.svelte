<!--@component

# Admin settings group

The form of one group of the project's settings. The page of the project's own settings also shows what only an administrator of its account changes. The pages of the settings that open and close the apps say which app the time of the project's plan has closed or locked. A save of the languages loads the page anew, because the address and the app's own language list depend on them; the page then says that it was saved. Each save that lands sends `adminSettings_saved` with its `group`.
-->

<script lang="ts">
  import { FEATURE_KEYWORDS } from '@openvaa/app-shared';
  import { onMount, untrack } from 'svelte';
  import { takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { PlanNotice } from '#lib/admin/components/planNotice/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { SuspendedNotice } from '#lib/admin/components/suspendedNotice/index.ts';
  import { SettingsForm } from '#lib/admin/settings/components/index.ts';
  import { featuresOfGroup, groupOf } from '#lib/admin/settings/settingsFields.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { servedHref } from '#lib/i18n/routing.ts';
  import { page } from '$app/state';
  import type { SettingsReply } from '#lib/admin/settings/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: SettingsReply | null } = $props();

  // `t`, `getRoute` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, track } = ctx;

  const announcer = createLiveAnnouncer();

  const group = $derived(groupOf(page.params.group ?? '')!);
  const listHref = $derived(getRoute.current('AdminAppSettings'));

  /** An extra feature's name; one that this version of the app does not know, by its keyword. */
  function featureName(feature: string): string {
    const known = FEATURE_KEYWORDS.find((keyword) => keyword === feature);
    return known ? t(`adminApp.settings.account.feature.${known}`) : feature;
  }

  $effect(() => {
    if (form?.type !== 'saved') return;
    untrack(() => track('adminSettings_saved', { group: group.id }));
    // The page's address may be in a language that the project no longer has.
    if ('routing' in form && form.routing)
      window.location.assign(withOutcome(servedHref(page.url.pathname, form.routing), 'saved'));
    else untrack(() => announcer.announce(t('adminApp.collections.editor.saved')));
  });

  /** Whether the page was loaded anew after a save. */
  let saved = $state(false);
  onMount(() => {
    saved = takeOutcome() === 'saved';
  });
</script>

<AdminPage title={t(group.title)}>
  {#snippet ingress()}
    <p>{t(group.intro)}</p>
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <Button
      href={listHref}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.settings.title')}
      data-testid="admin-settings-back" />
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-settings-announcer">
      {announcer.message}
    </div>
    <StatusBanner
      tone="success"
      message={saved && !form ? t('adminApp.collections.editor.saved') : ''}
      data-testid="admin-settings-saved" />
    <SuspendedNotice />
    {#each ['voters', 'contestants'] as const as app}
      {#if data.settings?.timeOver[app]}
        <StatusBanner
          mode="static"
          tone="warning"
          message={t(`adminApp.settings.timeOver.${app}`)}
          data-testid="admin-settings-timeOver-{app}" />
      {/if}
    {/each}
    <PlanNotice features={featuresOfGroup(group)} />
    {#if data.settings}
      {#key data.settings.version}
        <SettingsForm {group} data={data.settings} {form} cancelHref={listHref} />
      {/key}
      {#if data.settings.account}
        {@const { status, features, host } = data.settings.account}
        <section class="gap-sm flex flex-col" data-testid="admin-settings-account">
          <h2 class="text-lg font-bold">{t('adminApp.settings.account.title')}</h2>
          <p>{t('adminApp.settings.account.intro')}</p>
          <dl class="gap-x-md grid grid-cols-[auto_1fr]">
            <dt class="font-bold">{t('adminApp.settings.account.status')}</dt>
            <dd>
              {t(`adminApp.settings.account.${status}`)}
            </dd>
            <dt class="font-bold">{t('adminApp.settings.account.host')}</dt>
            <dd>{host ?? t('adminApp.collections.editor.notSet')}</dd>
            <dt class="font-bold">{t('adminApp.settings.account.features')}</dt>
            <dd>
              {features === null
                ? t('adminApp.settings.account.unknown')
                : new Intl.ListFormat(ctx.locale, { style: 'short', type: 'unit' }).format(features.map(featureName)) ||
                  t('adminApp.collections.editor.none')}
            </dd>
          </dl>
        </section>
      {/if}
    {/if}
  </div>
</AdminPage>
