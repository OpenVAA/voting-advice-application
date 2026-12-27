<!--
@component Ask for a code of the signed-in account's authenticator app. In `setUp` mode it first starts a set-up and shows the QR code and its secret as text.

### Dynamic component

Accesses the component context for its translations, and the account's second factor through a data writer of the page's project.

### Properties

- `mode`: `setUp` or `verify`.
- `afterDone`: Called once a right code has been confirmed.

### Accessibility

- The code field is labelled, takes digits alone and offers the one-time code of the device.
- A wrong code and a failed set-up are announced as alerts.
- The secret is shown as text beside the QR code, so the set-up does not need a camera.

### Usage

```tsx
<SecondFactorForm mode="verify" afterDone={refreshAll} />
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { onMount } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { prepareDataWriter } from '#lib/contexts/utils/prepareDataWriter.ts';
  import type { SecondFactorEnrollment } from '#lib/api/base/dataWriter.type.ts';
  import type { SecondFactorFormProps } from './SecondFactorForm.type';

  let { mode, afterDone }: SecondFactorFormProps = $props();

  const { t } = getComponentContext();

  const formId = $props.id();

  let enrollment = $state<SecondFactorEnrollment | undefined>();
  let code = $state('');
  let status = $state<'idle' | 'checking' | 'wrong' | 'failed' | 'setUpFailed'>('idle');

  const digits = $derived(code.replace(/\D/g, ''));

  onMount(() => {
    // svelte-warning: accepted — the mode is fixed for the life of the form, so it is read once at mount.
    if (mode === 'setUp') void startSetUp();
  });

  async function startSetUp(): Promise<void> {
    status = 'idle';
    try {
      enrollment = await prepareDataWriter().enrollSecondFactor();
    } catch (error) {
      log.error('Failed to start the set-up of a second factor', { err: error });
      status = 'setUpFailed';
    }
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (status === 'checking' || digits.length !== 6) return;
    status = 'checking';
    try {
      const result = await prepareDataWriter().verifySecondFactor({ code: digits, factorId: enrollment?.factorId });
      if (result.type !== 'success') {
        status = 'wrong';
        return;
      }
      await afterDone();
      status = 'idle';
    } catch (error) {
      log.error('Failed to confirm the code of a second factor', { err: error });
      status = 'failed';
    }
  }

  const errorMessage = $derived(
    status === 'wrong'
      ? t('adminApp.secondFactor.form.wrongCode')
      : status === 'failed'
        ? t('adminApp.secondFactor.form.failed')
        : status === 'setUpFailed'
          ? t('adminApp.secondFactor.form.setUpFailed')
          : undefined
  );
</script>

<form
  id={formId}
  class="gap-md flex w-full flex-col items-center"
  onsubmit={handleSubmit}
  data-testid="second-factor-form">
  {#if mode === 'setUp'}
    {#if enrollment}
      <ol class="gap-sm ps-lg flex w-full max-w-md list-decimal flex-col">
        <li>{t('adminApp.secondFactor.form.stepApp')}</li>
        <li>
          {t('adminApp.secondFactor.form.stepScan')}
          <img
            class="qr my-md p-md mx-auto"
            src={enrollment.qrCode}
            width="200"
            height="200"
            alt={t('adminApp.secondFactor.form.qrAlt')} />
          <span class="block">{t('adminApp.secondFactor.form.secretLabel')}</span>
          <code class="block break-all select-all" translate="no" data-testid="second-factor-secret">
            {enrollment.secret}
          </code>
        </li>
        <li>{t('adminApp.secondFactor.form.stepCode')}</li>
      </ol>
    {:else if status !== 'setUpFailed'}
      <Loading />
    {/if}
  {/if}

  {#if mode === 'verify' || enrollment}
    <div class="w-full max-w-md">
      <Input
        bind:value={code}
        type="text"
        id="{formId}-code"
        name="code"
        label={t('adminApp.secondFactor.form.codeLabel')}
        autocomplete="one-time-code"
        inputmode="numeric"
        maxlength={7}
        aria-required="true"
        oninput={({ currentTarget }) => {
          if (currentTarget instanceof HTMLInputElement) code = currentTarget.value;
        }} />
    </div>
  {/if}

  <LiveErrorMessage class="my-md" message={errorMessage} data-testid="second-factor-error" />

  {#if status === 'setUpFailed'}
    <Button variant="main" text={t('adminApp.secondFactor.form.tryAgain')} onclick={startSetUp} />
  {:else}
    <Button
      type="submit"
      variant="main"
      text={t('adminApp.secondFactor.form.confirm')}
      disabled={digits.length !== 6}
      loading={status === 'checking'}
      loadingText={t('adminApp.secondFactor.form.checking')}
      data-testid="second-factor-submit" />
  {/if}
</form>

<style>
  /* A QR code is scanned dark on light, whatever the theme. */
  .qr {
    background: #fff;
  }
</style>
