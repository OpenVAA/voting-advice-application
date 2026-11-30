<!--
@component A modal dialog that asks for an app's consent to collect usage data. It opens as it mounts, and the page under it is inert while it is open.

Its title and body are the prompt of its app built from the live configuration (`buildConsentPrompt`). The voter prompt asks explicit consent to collect the voter's answers for research: what is collected and that it reveals political opinions, the one research purpose, the legal basis, how events are joined, the controller, the processor, the retention period, and how to refuse and withdraw. The Admin App's prompt asks consent for the usage data of the Admin App alone, with the same facts and no political-opinion text. The consent control below it offers agree and decline with equal prominence, and records the choice as the choice of `app`, whatever the current route.

Choosing in the consent control records that choice and closes the dialog. Closing it without a choice, by Escape, its close button, a click on the backdrop or a close the platform makes, is a decline: it is recorded exactly as the decline button records it.

The dialog asks only while the current route belongs to `app`. When a navigation leaves that app, or the dialog mounts on a route outside it, it closes and records nothing, so a prompt of one app is never answered on another app's page.

### Dynamic component

Accesses `AppContext` for the translations, `setDataConsent`, the analytics policy and the survey settings.

### Properties

- `app`: The app whose consent the dialog asks, which picks its prompt and its test id, `` `${app}-consent-prompt` ``. Default: `'voter'`.
- Any valid properties of a `<Modal>` component.

### Callbacks

- `onClose`: Callback for when the dialog closes, after a decline without a choice has been recorded, and also when it closes because the route left `app`.

### Usage

```tsx
<DataConsentPopup/>
<DataConsentPopup app="admin"/>
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { appOfRoute } from '$lib/analytics/appOfRoute';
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
  // Set once the dialog is answered or dropped: its close then records nothing more.
  let settled = false;
  let opened = false;

  // Open while the route is in `app`; once it is not, close without recording.
  $effect(() => {
    const inApp = page.route.id != null && appOfRoute(page.route.id) === app;
    untrack(() => {
      if (settled) return;
      if (!inApp) {
        settled = true;
        modalRef?.closeModal();
      } else if (!opened) {
        opened = true;
        modalRef?.openModal();
      }
    });
  });

  function handleChoice(): void {
    settled = true;
    modalRef?.closeModal();
  }

  function handleClose(): void {
    if (!settled) setDataConsent('denied', app);
    settled = true;
    onClose?.();
  }
</script>

<!-- bind: keep — modalRef is plain let Modal; single ref read in the route effect and the choice handler -->
<Modal
  bind:this={modalRef}
  title={t(prompt ? prompt[0].key : 'privacy.notice.page.title')}
  data-testid="{app}-consent-prompt"
  {...restProps}
  onClose={handleClose}>
  <ConsentNotice parts={prompt?.slice(1)} data-testid="{app}-consent-notice" />
  {#snippet actions()}
    <DataConsent {app} onChange={handleChoice} description="none" class="w-full" />
  {/snippet}
</Modal>
