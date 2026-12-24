<!--@component

# Admin settings group

The form of one group of the project's settings. The page of the project's own settings also shows what only an administrator of its account changes. A save of the languages loads the page anew, because the address and the app's own language list depend on them.
-->

<script lang="ts">
  import { FEATURE_KEYWORDS } from '@openvaa/app-shared';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { SettingsForm } from '#lib/admin/settings/components/index.ts';
  import { groupOf } from '#lib/admin/settings/settingsFields.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { page } from '$app/state';
  import type { SettingsReply } from '#lib/server/admin/settingsPages.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();

  const reply = $derived(form as (SettingsReply & { href?: string }) | null);
  const group = $derived(groupOf(page.params.group ?? '')!);
  const listHref = $derived(getRoute.current('AdminAppSettings'));

  /** An extra feature's name; one that this version of the app does not know, by its keyword. */
  function featureName(feature: string): string {
    const known = FEATURE_KEYWORDS.find((keyword) => keyword === feature);
    return known ? t(`adminApp.settings.account.feature.${known}`) : feature;
  }

  $effect(() => {
    if (reply?.type === 'saved' && reply.href) window.location.assign(reply.href);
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
      {reply?.type === 'saved' ? t('adminApp.collections.editor.saved') : ''}
    </div>
    {#if data.settings}
      {#key data.settings.version}
        <SettingsForm {group} data={data.settings} form={reply} cancelHref={listHref} />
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
                : features.map(featureName).join(', ') || t('adminApp.collections.editor.none')}
            </dd>
          </dl>
        </section>
      {/if}
    {/if}
  </div>
</AdminPage>
