<!--@component
# Admin Home Page

The Admin App's landing page: who the project's apps are open to, the offer to set the project up, and the pages the project offers as blocks by group, without those of a disabled feature or that need a permission the admin lacks. Below them the admin's own settings, and which language mail to the admin is sent in.
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { SuspendedNotice } from '#lib/admin/components/suspendedNotice/index.ts';
  import { getOfferedPageGroups, pageRoute } from '#lib/admin/features.ts';
  import { PROJECT_ACCESS, projectAccessKey } from '#lib/admin/projectAccess.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { page } from '$app/state';
  import type { ProjectAccess } from '#lib/admin/projectAccess.ts';

  const { t, getRoute } = getAppContext();

  const TONE_CLASS = {
    plain: 'bg-base-300',
    open: 'bg-base-300 [&_svg]:text-success',
    stopped: 'bg-warning text-base-100'
  } as const;

  const access = $derived(page.data.projectAccess as ProjectAccess | null | undefined);
  const setupState = $derived(page.data.setupState as 'new' | 'again' | 'closed');
  const maySetAccess = $derived(!page.data.permissions || page.data.permissions.includes('project.edit_app_settings'));
</script>

{#snippet accessBadge(access: ProjectAccess)}
  <Icon name={PROJECT_ACCESS[access].icon} size="sm" />{t(projectAccessKey(access))}
{/snippet}

<AdminPage title={t('adminApp.common.home')}>
  {#snippet ingress()}
    <p>{t('adminApp.common.description')}</p>
  {/snippet}

  <div class="gap-lg flex flex-col items-center text-center">
    <SuspendedNotice />
    {#if access}
      {@const badgeClass = `gap-6 px-md inline-flex min-h-[2rem] items-center rounded-full text-sm font-bold ${TONE_CLASS[PROJECT_ACCESS[access].tone]}`}
      {#if maySetAccess}
        <a
          class="{badgeClass} text-neutral hover:underline"
          href={getRoute.current({ route: 'AdminAppSettingsGroup', group: 'access' })}
          title={t('adminApp.common.access.hint')}
          data-testid="admin-home-access"
          data-access={access}>{@render accessBadge(access)}</a>
      {:else}
        <span class={badgeClass} data-testid="admin-home-access" data-access={access}
          >{@render accessBadge(access)}</span>
      {/if}
    {/if}
    {#if setupState === 'new' || setupState === 'again'}
      <div class="gap-md flex flex-col items-center" data-testid="admin-home-setup">
        <p>{t(`adminApp.setup.offer.${setupState}`)}</p>
        {#if setupState === 'new'}
          <Button variant="main" href={getRoute.current('AdminAppSetup')} text={t('adminApp.setup.title')} />
        {:else}
          <Button href={getRoute.current('AdminAppSetup')} text={t('adminApp.setup.done.change')} icon="settings" />
        {/if}
      </div>
    {/if}
  </div>
  <div class="wide gap-md mx-auto flex w-full max-w-[64rem] flex-wrap justify-center">
    {#each getOfferedPageGroups(page.data) as { group, titleKey, pages } (group)}
      <section
        class="bg-base-200 px-md py-lg flex max-w-full flex-[0_1_20.5rem] flex-col rounded-lg"
        aria-labelledby="admin-home-{group}"
        data-testid="admin-home-group">
        <h2 id="admin-home-{group}" class="mb-sm ps-md text-base font-bold">{t(titleKey)}</h2>
        <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
        <ul class="flex list-none flex-col pl-0" role="list">
          {#each pages as feature (feature.titleKey)}
            <li><Button href={getRoute.current(pageRoute(feature))} text={t(feature.titleKey)} icon={feature.icon} /></li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
  <div
    class="wide gap-sm border-base-300 pt-lg mx-auto flex w-full max-w-[64rem] flex-col items-center border-t text-center">
    <Button
      href={getRoute.current('AdminAppSecondFactor')}
      text={t('adminApp.common.ownSettings')}
      icon="profile"
      data-testid="admin-home-own" />
    <p class="text-secondary max-w-xl text-sm">{t('adminApp.common.mailLanguage')}</p>
  </div>
</AdminPage>
