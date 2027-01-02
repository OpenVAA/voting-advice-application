<!--@component
# Admin Home Page

The Admin App's landing page: who the project's apps are open to, the way to the list of getting started, and the pages the project offers as blocks by group, without those of a disabled feature or that need a permission the admin lacks. While the project's setup waits for the user, only the settings and the project file are open, and a sentence says why. Below them the admin's own settings, and which language mail to the admin is sent in.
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
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const { t, getRoute } = getAppContext();

  const TONE_CLASS = {
    plain: 'bg-base-300 text-neutral',
    open: 'bg-base-300 text-neutral',
    stopped: 'bg-warning text-warning-content'
  } as const;

  const access = $derived(data.projectAccess);
  /** Whether the setup's steps are not all saved, which keeps the other pages closed. */
  const setupPending = $derived(data.setupPending);

  /** The pages that are open before the project is set up: its settings hold the access, and the file sets everything up at once. */
  const EARLY: ReadonlyArray<string> = ['AdminAppSettings', 'AdminAppProjectFile'];
  const maySetAccess = $derived(!page.data.permissions || page.data.permissions.includes('project.edit_app_settings'));
</script>

{#snippet accessBadge(access: ProjectAccess)}
  <Icon
    name={PROJECT_ACCESS[access].icon}
    size="sm"
    color={PROJECT_ACCESS[access].tone === 'open' ? 'success' : 'current'} />{t(projectAccessKey(access))}
{/snippet}

<AdminPage title={t('adminApp.common.home')}>
  {#snippet ingress()}
    <p>{t('adminApp.common.description')}</p>
  {/snippet}

  <div class="gap-lg flex flex-col items-center text-center">
    <SuspendedNotice />
    {#if access}
      {@const badgeClass = `gap-6 px-md inline-flex min-h-32 items-center rounded-full text-sm font-bold ${TONE_CLASS[PROJECT_ACCESS[access].tone]}`}
      {#if maySetAccess}
        <a
          class="{badgeClass} hover:underline"
          href={getRoute.current({ route: 'AdminAppSettingsGroup', group: 'access' })}
          title={t('adminApp.common.access.hint')}
          data-testid="admin-home-access"
          data-access={access}>{@render accessBadge(access)}</a>
      {:else}
        <span class={badgeClass} data-testid="admin-home-access" data-access={access}
          >{@render accessBadge(access)}</span>
      {/if}
    {/if}
    {#if data.voterAppHref && (access === 'closed' || access === 'contestants' || access === 'maintenance')}
      <div class="gap-xs flex flex-col items-center">
        <!-- Another document: the address may be on the project's own host, and the entry redirects. -->
        <Button
          class="w-auto"
          href={data.voterAppHref}
          data-sveltekit-reload
          text={t('adminApp.common.access.openVoterApp')}
          icon="show"
          data-testid="admin-home-preview" />
        <p class="small-info max-w-xl">{t('adminApp.common.access.openVoterAppHint')}</p>
      </div>
    {/if}
    <Button
      variant="main"
      class="w-auto"
      href={getRoute.current('AdminAppGettingStarted')}
      text={t(setupPending ? 'adminApp.setup.home.setUp' : 'adminApp.setup.title')}
      data-testid="admin-home-start" />
    {#if setupPending}
      <p id="admin-home-pending" class="small-info" data-testid="admin-home-pending">
        {t('adminApp.setup.home.pending')}
      </p>
    {/if}
  </div>
  <div class="page-wide gap-md mx-auto flex w-full max-w-5xl flex-wrap justify-center">
    {#each getOfferedPageGroups(page.data) as { group, titleKey, pages } (group)}
      <section
        class="bg-base-200 px-md py-lg flex max-w-full flex-[0_1_20.5rem] flex-col rounded-lg"
        aria-labelledby="admin-home-{group}"
        data-testid="admin-home-group">
        <h2 id="admin-home-{group}" class="mb-sm ps-md text-base font-bold">{t(titleKey)}</h2>
        <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
        <ul class="flex list-none flex-col p-0" role="list">
          {#each pages as feature (feature.titleKey)}
            <li>
              <Button
                href={getRoute.current(pageRoute(feature))}
                text={t(feature.titleKey)}
                icon={feature.icon}
                disabled={setupPending && !EARLY.includes(feature.route)}
                disabledReasonId={setupPending ? 'admin-home-pending' : undefined} />
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
  <div
    class="page-wide gap-sm border-base-300 pt-lg mx-auto flex w-full max-w-5xl flex-col items-center border-t text-center">
    <Button
      href={getRoute.current('AdminAppUserSettings')}
      text={t('adminApp.userSettings.title')}
      icon="profile"
      data-testid="admin-home-user-settings" />
    <p class="small-info max-w-xl">{t('adminApp.common.mailLanguage')}</p>
  </div>
</AdminPage>
