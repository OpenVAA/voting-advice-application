<!--@component

# Admin settings

The groups of the project's settings, each linked to its form, with how many settings the project has changed and what contradicts there, linked to the setting that fixes it.
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { SuspendedNotice } from '#lib/admin/components/suspendedNotice/index.ts';
  import { settingControlId } from '#lib/admin/settings/components/index.ts';
  import { groupOf, keyOf } from '#lib/admin/settings/settingsFields.ts';
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { SettingWarning } from '#lib/admin/settings/settingsAdvice.ts';
  import type { SettingsGroup } from '#lib/admin/settings/settingsFields.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();

  const groups = $derived((data.groups ?? []).map((summary) => ({ ...summary, group: groupOf(summary.id)! })));

  function hrefOf({ id }: SettingsGroup): string {
    return getRoute.current({ route: 'AdminAppSettingsGroup', group: id });
  }

  /** The address of the control of the setting a warning is about. */
  function warningHref(group: SettingsGroup, { field }: SettingWarning): string {
    const setting = group.fields.find((entry) => keyOf(entry) === field)!;
    return `${hrefOf(group)}#${settingControlId(setting, projectLocales()[0])}`;
  }
</script>

<AdminPage title={t('adminApp.settings.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.settings.intro')}</p>
  {/snippet}

  <SuspendedNotice class="mb-lg" />
  <ul class="gap-lg flex w-full flex-col" data-testid="admin-settings-groups">
    {#each groups as { id, group, changed, warnings } (id)}
      <li class="gap-xs flex flex-col" data-testid="admin-settings-group-{id}">
        <h2 class="text-lg font-bold"><a class="link" href={hrefOf(group)}>{t(group.title)}</a></h2>
        <p>{t(group.intro)}</p>
        {#if group.store === 'app' && changed > 0}
          <p class="small-info">{t('adminApp.settings.changed', { count: changed })}</p>
        {/if}
        {#each warnings as warning (warning.field)}
          <p class="gap-xs flex items-start">
            <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />
            <a class="link" href={warningHref(group, warning)}>{t(warning.message, warning.params)}</a>
          </p>
        {/each}
      </li>
    {/each}
  </ul>
</AdminPage>
