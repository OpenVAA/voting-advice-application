<!--@component

# Two-step sign-in

- Says whether the signed-in administrator's account has a second factor.
- Without one, sets up an authenticator app. With one, offers to turn it off. An account that must have one is offered a new authenticator in its place, and is asked to set it up as soon as the old one is removed.
- The state is the protected layout's `secondFactor`, read again after each change.

### Accessibility

- A set-up that worked and a factor turned off are announced by a polite status, which is always rendered.
- The control that made the change leaves the page with it, so focus then moves to the page's heading.
- A removal that failed is announced as an alert.

-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const { removeSecondFactor, t, track } = getAdminContext();

  let status = $state<'idle' | 'removing' | 'failed'>('idle');
  /** The change this page last made, which the status announces. */
  let changed = $state<'turnedOn' | 'turnedOff' | undefined>();

  async function remove(): Promise<void> {
    status = 'removing';
    changed = undefined;
    try {
      await removeSecondFactor();
      track('adminSecondFactor_changed', { action: 'remove' });
      await refreshAll();
      status = 'idle';
      await announce('turnedOff');
    } catch (error) {
      log.error('Failed to remove the second factor', { err: error });
      status = 'failed';
    }
  }

  async function afterSetUp(): Promise<void> {
    track('adminSecondFactor_changed', { action: 'setUp' });
    await refreshAll();
    await announce('turnedOn');
  }

  /**
   * Say what changed, and move focus to the page's heading when the control that held it has left the page.
   */
  async function announce(change: 'turnedOn' | 'turnedOff'): Promise<void> {
    changed = change;
    await tick();
    if (document.activeElement && document.activeElement !== document.body) return;
    document.querySelector<HTMLElement>('h1')?.focus();
  }
</script>

<AdminPage title={t('adminApp.secondFactor.page.title')} data-testid="admin-second-factor">
  {#snippet ingress()}
    <p>{t('adminApp.secondFactor.page.intro')}</p>
  {/snippet}
  <StatusBanner
    tone="success"
    message={changed ? t(`adminApp.secondFactor.page.${changed}`) : ''}
    data-testid="second-factor-changed" />
  <StatusBanner
    mode="alert"
    tone="error"
    message={status === 'failed' ? t('adminApp.secondFactor.page.removeFailed') : ''}
    data-testid="second-factor-status" />
  {#if data.secondFactor?.enrolled}
    <p data-testid="second-factor-on">{t('adminApp.secondFactor.page.on')}</p>
    <p class="mt-md">{t('adminApp.secondFactor.page.lost')}</p>
    {#if data.secondFactor.required}
      <p class="mt-md" data-testid="second-factor-required">{t('adminApp.secondFactor.page.requiredInfo')}</p>
    {/if}
    <Button
      class="mt-lg"
      color="warning"
      text={t(data.secondFactor.required ? 'adminApp.secondFactor.page.replace' : 'adminApp.secondFactor.page.remove')}
      loading={status === 'removing'}
      onclick={remove}
      data-testid="second-factor-remove" />
  {:else}
    <p class="mb-lg" data-testid="second-factor-off">{t('adminApp.secondFactor.page.off')}</p>
    <SecondFactorForm mode="setUp" afterDone={afterSetUp} />
  {/if}
</AdminPage>
