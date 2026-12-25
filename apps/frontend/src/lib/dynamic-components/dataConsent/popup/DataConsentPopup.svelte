<!--
@component A modal dialog that asks the voter for data consent. It opens as it mounts, and the page under it is inert while it is open.

Choosing in its consent control records that choice and closes the dialog. Closing it without a choice, by Escape, its close button, a click on the backdrop or a close the platform makes, is a decline: it is recorded exactly as the decline button records it.

### Dynamic component

Accesses `AppContext` for the translations, `setDataConsent` and `research`: the question is `dynamic.privacy.dataConsentIntro.popup`, or `dynamic.privacy.dataConsentIntro.popupTracked` while the tab holds a research tracking id.

### Properties

- Any valid properties of a `<Modal>` component.

### Callbacks

- `onClose`: Callback for when the dialog closes, after a decline without a choice has been recorded.

### Usage

```tsx
<DataConsentPopup/>
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { DataConsent, DataConsentInfoButton } from '../';
  import type { DataConsentPopupProps } from './DataConsentPopup.type';

  let { onClose, ...restProps }: DataConsentPopupProps = $props();

  const ctx = getAppContext();
  const { setDataConsent, t } = ctx;

  const introKey = $derived(
    ctx.research.holdsTrackingId
      ? 'dynamic.privacy.dataConsentIntro.popupTracked'
      : 'dynamic.privacy.dataConsentIntro.popup'
  );

  let modalRef: Modal;
  let chosen = false;

  onMount(() => modalRef?.openModal());

  function handleChoice(): void {
    chosen = true;
    modalRef?.closeModal();
  }

  function handleClose(): void {
    if (!chosen) setDataConsent('denied');
    onClose?.();
  }
</script>

<!-- bind: keep — modalRef is plain let Modal; single ref read in onMount and the choice handler -->
<Modal
  bind:this={modalRef}
  title={t('common.privacy.dataCollection.title')}
  data-testid="voter-consent-prompt"
  {...restProps}
  onClose={handleClose}>
  <div class="gap-md grid grid-flow-row">
    <p class="my-0" lang={overrideLang(introKey)}>{t(introKey)}</p>
    <DataConsentInfoButton class="!inline" />
  </div>
  {#snippet actions()}
    <DataConsent onChange={handleChoice} description="none" />
  {/snippet}
</Modal>
