<!--
@component Show a button that opens a modal with the privacy notice of the current app.

### Dynamic component

Accesses `AppContext` for the translations, the analytics policy and the survey settings. The modal shows the consent prompt of the app the current route belongs to (`buildConsentPrompt`), or that app's privacy sections (`buildPrivacySections`) when no prompt applies, both built from the live configuration.

### Properties

- Any valid properties of a `<Button>` component.

### Usage

```tsx
<DataConsentInfoButton/>
<DataConsentInfoButton class="!inline"/>
```
-->

<script lang="ts">
  import { buildConsentPrompt, buildPrivacySections } from '$lib/analytics/notice';
  import { Button } from '$lib/components/button';
  import { Modal } from '$lib/components/modal';
  import { getAppContext } from '$lib/contexts/app';
  import { ConsentNotice } from './';
  import { noticeConfigFor } from './noticeConfig';
  import type { DataConsentInfoButtonProps } from './DataConsentInfoButton.type';

  let { ...restProps }: DataConsentInfoButtonProps = $props();

  const ctx = getAppContext();
  const { t } = ctx;
  // analyticsPolicy and appSettings are reactive accessors — read via ctx.X, never destructure.
  const config = $derived.by(() => {
    const policy = ctx.analyticsPolicy.current;
    return policy.app ? noticeConfigFor(policy.app, policy, ctx.appSettings.survey) : undefined;
  });
  const prompt = $derived(config ? buildConsentPrompt(config) : undefined);
  const sections = $derived(config && !prompt ? buildPrivacySections(config) : undefined);
  let modalRef: Modal;
</script>

<Button
  variant="icon"
  icon="info"
  iconPos="left"
  onclick={() => modalRef?.openModal()}
  text={t('privacy.dataConsentInfoButton')}
  {...restProps} />

<!-- bind: keep — modalRef is plain let Modal; single ref read in onclick -->
<Modal bind:this={modalRef} title={t(prompt ? prompt[0].key : 'privacy.notice.page.title')}>
  <ConsentNotice parts={prompt?.slice(1)} {sections} headingLevel={3} />
  {#snippet actions()}
    <div class="mx-auto flex w-full max-w-md flex-col">
      <Button onclick={() => modalRef?.closeModal()} text={t('common.close')} variant="main" />
    </div>
  {/snippet}
</Modal>
