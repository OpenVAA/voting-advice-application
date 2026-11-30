<!--
@component A modal dialog that asks for an app's consent to collect usage data. It opens as it mounts, and the page under it is inert while it is open.

Its title and body are the prompt of its app built from the live configuration (`buildConsentPrompt`). The voter prompt asks explicit consent to collect the voter's answers for research: what is collected and that it reveals political opinions, the one research purpose, the legal basis, how events are joined, the controller, the processor, the retention period, and how to refuse and withdraw. The Admin App's prompt asks consent for the usage data of the Admin App alone, with the same facts and no political-opinion text. The consent control below it offers agree and decline with equal prominence, and records the choice of the app of the current route.

Choosing in the consent control records that choice and closes the dialog. Closing it without a choice, by Escape, its close button, a click on the backdrop or a close the platform makes, is a decline: it is recorded exactly as the decline button records it.

### Dynamic component

Accesses `AppContext` for the translations, `setDataConsent`, the analytics policy and the survey settings.

### Properties

- `app`: The app whose consent the dialog asks, which picks its prompt and its test id, `` `${app}-consent-prompt` ``. Default: `'voter'`.
- Any valid properties of a `<Modal>` component.

### Callbacks

- `onClose`: Callback for when the dialog closes, after a decline without a choice has been recorded.

### Usage

```tsx
<DataConsentPopup/>
<DataConsentPopup app="admin"/>
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { buildConsentPrompt } from '$lib/analytics/notice';
  import { Modal } from '$lib/components/modal';
  import { getAppContext } from '$lib/contexts/app';
  import { ConsentNotice, DataConsent, noticeConfigFor } from '../';
  import type { DataConsentPopupProps } from './DataConsentPopup.type';

  let { app = 'voter', onClose, ...restProps }: DataConsentPopupProps = $props();

  const ctx = getAppContext();
  const { setDataConsent, t } = ctx;
  // analyticsPolicy and appSettings are reactive accessors — read via ctx.X, never destructure.
  const prompt = $derived(
    buildConsentPrompt(noticeConfigFor(app, ctx.analyticsPolicy.current, ctx.appSettings.survey))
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
  title={t(prompt ? prompt[0].key : 'privacy.notice.page.title')}
  data-testid="{app}-consent-prompt"
  {...restProps}
  onClose={handleClose}>
  <ConsentNotice parts={prompt?.slice(1)} data-testid="{app}-consent-notice" />
  {#snippet actions()}
    <DataConsent onChange={handleChoice} description="none" class="w-full" />
  {/snippet}
</Modal>
