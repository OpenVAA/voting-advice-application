<!--@component

# Two-step sign-in, in the user's settings

- Says whether the signed-in administrator's account has a second factor.
- Without one, a button starts the set-up of an authenticator app. With one, offers to turn it off. An account that must have one is offered a new authenticator in its place, and is asked to set it up as soon as the old one is removed.
- After each change every load is rerun, so that `state` is read again.

### Properties

- `state`: the state of the account's second factor.
- `headingId`: the id of the section's heading.

### Accessibility

- A set-up that worked and a factor turned off are announced by a polite status, which is always rendered.
- The control that made the change leaves the page with it, so focus then moves to the section's heading.
- A removal that failed is announced as an alert.

### Usage

```tsx
<SecondFactorSettings state={data.secondFactor} headingId="two-step" />
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { SecondFactorSettingsProps } from './SecondFactorSettings.type';

  let { state: factor, headingId }: SecondFactorSettingsProps = $props();

  const { removeSecondFactor, t, track } = getAdminContext();

  let status = $state<'idle' | 'removing' | 'failed'>('idle');
  /** Whether the set-up is shown: it starts only when asked for, because showing it registers an authenticator that waits for its code. */
  let settingUp = $state(false);
  /** The change this section last made, which the status announces. */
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
    settingUp = false;
    await refreshAll();
    await announce('turnedOn');
  }

  /** Say what changed, and move focus to the section's heading when the control that held it has left the page. */
  async function announce(change: 'turnedOn' | 'turnedOff'): Promise<void> {
    changed = change;
    await tick();
    if (document.activeElement && document.activeElement !== document.body) return;
    document.getElementById(headingId)?.focus();
  }
</script>

<section class="mt-lg self-stretch" aria-labelledby={headingId} data-testid="admin-second-factor">
  <h2 id={headingId} tabindex="-1" class="mx-md mt-lg mb-md text-lg">{t('adminApp.secondFactor.page.title')}</h2>
  <div class="mx-md gap-md flex flex-col">
    <p>{t('adminApp.secondFactor.page.intro')}</p>
    <StatusBanner
      tone="success"
      message={changed ? t(`adminApp.secondFactor.page.${changed}`) : ''}
      data-testid="second-factor-changed" />
    <StatusBanner
      mode="alert"
      tone="error"
      message={status === 'failed' ? t('adminApp.secondFactor.page.removeFailed') : ''}
      data-testid="second-factor-status" />
    {#if factor?.enrolled}
      <p data-testid="second-factor-on">{t('adminApp.secondFactor.page.on')}</p>
      <p>{t('adminApp.secondFactor.page.lost')}</p>
      {#if factor.required}
        <p data-testid="second-factor-required">{t('adminApp.secondFactor.page.requiredInfo')}</p>
      {/if}
      <div class="flex justify-center">
        <Button
          color="warning"
          text={t(factor.required ? 'adminApp.secondFactor.page.replace' : 'adminApp.secondFactor.page.remove')}
          loading={status === 'removing'}
          onclick={remove}
          data-testid="second-factor-remove" />
      </div>
    {:else}
      <p data-testid="second-factor-off">{t('adminApp.secondFactor.page.off')}</p>
      {#if settingUp}
        <SecondFactorForm mode="setUp" afterDone={afterSetUp} />
      {:else}
        <div class="flex justify-center">
          <Button
            text={t('adminApp.secondFactor.page.setUp')}
            onclick={() => (settingUp = true)}
            data-testid="second-factor-set-up" />
        </div>
      {/if}
    {/if}
  </div>
</section>
