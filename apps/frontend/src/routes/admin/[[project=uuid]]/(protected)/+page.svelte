<!--@component
# Admin Home Page

Main landing page for admin section showing the tools the project offers, without those of a disabled feature, and which language mail to the admin is sent in
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { getOfferedFeaturePages } from '#lib/admin/features.ts';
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

  <div class="gap-sm mx-auto flex w-full max-w-xl flex-col">
    {#each getOfferedFeaturePages(page.data.disabledFeatures) as feature (feature.route)}
      <Button href={getRoute.current(feature.route)} text={t(feature.titleKey)} icon={feature.icon} iconPos="left" />
    {/each}
  </div>
</AdminPage>
