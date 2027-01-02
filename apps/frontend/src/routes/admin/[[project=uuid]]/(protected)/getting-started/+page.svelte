<!--@component

# Admin getting started

The steps from an empty project to an open one.
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { GettingStarted } from '#lib/admin/setup/components/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference.
  const { t } = getAdminContext();
</script>

<AdminPage title={t('adminApp.setup.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.setup.intro')}</p>
  {/snippet}

  {#if data.gettingStarted}
    <GettingStarted data={data.gettingStarted} options={data.options} />
  {/if}
</AdminPage>
