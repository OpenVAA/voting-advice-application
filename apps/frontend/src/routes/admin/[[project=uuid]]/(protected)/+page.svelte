<!--@component
# Admin Home Page

Main landing page for admin section showing the tools the project offers in groups, without those of a disabled feature or that need a permission the admin lacks, and which language mail to the admin is sent in
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { getOfferedPageGroups } from '#lib/admin/features.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { page } from '$app/state';

  const { t, getRoute } = getAppContext();
</script>

<AdminPage title={t('adminApp.common.home')}>
  {#snippet ingress()}
    <p>{t('adminApp.common.description')}</p>
    <p>{t('adminApp.common.mailLanguage')}</p>
  {/snippet}

  <div class="gap-lg mx-auto flex w-full max-w-xl flex-col">
    {#each getOfferedPageGroups(page.data) as { group, titleKey, pages } (group)}
      <section class="gap-sm flex flex-col" aria-labelledby="admin-home-{group}">
        <h2 id="admin-home-{group}" class="text-lg font-bold">{t(titleKey)}</h2>
        {#each pages as feature (feature.route)}
          <Button
            href={getRoute.current(feature.route)}
            text={t(feature.titleKey)}
            icon={feature.icon}
            iconPos="left" />
        {/each}
      </section>
    {/each}
  </div>
</AdminPage>
