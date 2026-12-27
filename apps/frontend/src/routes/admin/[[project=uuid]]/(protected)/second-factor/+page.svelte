<!--@component

# Two-step sign-in

- Says whether the signed-in administrator's account has a second factor.
- Without one, sets up an authenticator app. With one, offers to turn it off, which an account that must have one answers by being asked to set it up again.
- The state is the protected layout's `secondFactor`, read again after each change.

-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { SecondFactorForm } from '#lib/admin/secondFactor/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { prepareDataWriter } from '#lib/contexts/utils/prepareDataWriter.ts';
  import { refreshAll } from '$app/navigation';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const { t } = getAdminContext();

  let status = $state<'idle' | 'removing' | 'failed'>('idle');

  async function remove(): Promise<void> {
    status = 'removing';
    try {
      await prepareDataWriter().removeSecondFactor();
      await refreshAll();
      status = 'idle';
    } catch (error) {
      log.error('Failed to remove the second factor', { err: error });
      status = 'failed';
    }
  }
</script>

<AdminPage title={t('adminApp.secondFactor.page.title')} data-testid="admin-second-factor">
  {#snippet ingress()}
    <p>{t('adminApp.secondFactor.page.intro')}</p>
  {/snippet}
  <StatusBanner
    mode="alert"
    tone="error"
    message={status === 'failed' ? t('adminApp.secondFactor.page.removeFailed') : ''}
    data-testid="second-factor-status" />
  {#if data.secondFactor?.enrolled}
    <p data-testid="second-factor-on">{t('adminApp.secondFactor.page.on')}</p>
    <p class="mt-md">{t('adminApp.secondFactor.page.lost')}</p>
    <Button
      class="mt-lg"
      color="warning"
      text={t('adminApp.secondFactor.page.remove')}
      loading={status === 'removing'}
      onclick={remove}
      data-testid="second-factor-remove" />
  {:else}
    <p class="mb-lg" data-testid="second-factor-off">{t('adminApp.secondFactor.page.off')}</p>
    <SecondFactorForm mode="setUp" afterDone={refreshAll} />
  {/if}
</AdminPage>
