<!--
@component Ask for a code of the signed-in account's authenticator app. In `setUp` mode it first starts a set-up and shows the QR code and its secret as text.

### Dynamic component

Accesses the component context for its translations and `AuthContext` for the account's second factor, so it can be shown in either app.

### Properties

- `mode`: `setUp` or `verify`.
- `afterDone`: Called once a right code has been confirmed.

### Accessibility

- The code field is labelled, takes digits alone and offers the one-time code of the device.
- A wrong code is said on the code field, which names it as its error. Too many tries, a check that failed and a failed set-up are announced as alerts.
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
  import { getAuthContext } from '#lib/contexts/auth/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { SecondFactorEnrollment } from '#lib/api/base/dataWriter.type.ts';
  import type { SecondFactorFormProps } from './SecondFactorForm.type';

  let { mode, afterDone }: SecondFactorFormProps = $props();

  const { t } = getComponentContext();
  const { enrollSecondFactor, verifySecondFactor } = getAuthContext();

  const formId = $props.id();

  let enrollment = $state<SecondFactorEnrollment | undefined>();
  let code = $state('');
  let codeError = $state<string | undefined>();
  let status = $state<'idle' | 'checking' | 'throttled' | 'failed' | 'setUpFailed'>('idle');

  const digits = $derived(code.replace(/\D/g, ''));

  onMount(() => {
    // svelte-warning: accepted — the mode is fixed for the life of the form, so it is read once at mount.
    if (mode === 'setUp') void startSetUp();
  });

  async function startSetUp(): Promise<void> {
    status = 'idle';
    try {
      enrollment = await enrollSecondFactor();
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
      const result = await verifySecondFactor({ code: digits, factorId: enrollment?.factorId });
      if (result.type !== 'success') {
        if (result.reason === 'throttled') {
          status = 'throttled';
        } else {
          status = 'idle';
          codeError = t('adminApp.secondFactor.form.wrongCode');
        }
        return;
      }
      await afterDone();
      status = 'idle';
    } catch (error) {
      log.error('Failed to confirm the code of a second factor', { err: error });
      status = 'failed';
    }
  }

  const failureMessage = $derived(
    status === 'throttled'
      ? t('adminApp.secondFactor.form.throttled')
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
          <!-- A QR code is scanned dark on light, so its ground is the light scheme's, whatever the page's. -->
          <img
            class="my-md p-md bg-base-100 mx-auto"
            data-theme="light"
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
        bind:error={codeError}
        type="text"
        id="{formId}-code"
        name="code"
        label={t('adminApp.secondFactor.form.codeLabel')}
        autocomplete="one-time-code"
        inputmode="numeric"
        maxlength={7}
        aria-required="true"
        commitOn="input"
        errorTestId="second-factor-error" />
    </div>
  {/if}

  <LiveErrorMessage class="my-md" message={failureMessage} data-testid="second-factor-failure" />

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
