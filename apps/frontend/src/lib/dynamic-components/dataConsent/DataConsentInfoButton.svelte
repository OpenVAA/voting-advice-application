<!--
@component Show a button that opens a modal describing the data the app collects.

### Dynamic component

Accesses `AppContext` for the translations and `research`. The modal shows `common.privacy.dataCollection.content`, or `common.privacy.dataCollection.contentTracked` while the tab holds a research tracking id, and `privacy.dataCollection.info`. None of them names an analytics provider.

### Properties

- Any valid properties of a `<Button>` component.

### Usage

```tsx
<DataConsentInfoButton/>
<DataConsentInfoButton class="!inline"/>
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import type { DataConsentInfoButtonProps } from './DataConsentInfoButton.type';

  let { ...restProps }: DataConsentInfoButtonProps = $props();

  const ctx = getAppContext();
  const { t } = ctx;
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
<Modal bind:this={modalRef} title={t('common.privacy.dataCollection.title')}>
  <p>
    {@html sanitizeHtml(
      ctx.research.holdsTrackingId
        ? t('common.privacy.dataCollection.contentTracked')
        : t('common.privacy.dataCollection.content')
    )}
  </p>
  <p>{t('privacy.dataCollection.info')}</p>
  {#snippet actions()}
    <div class="mx-auto flex w-full max-w-md flex-col">
      <Button onclick={() => modalRef?.closeModal()} text={t('common.close')} variant="main" />
    </div>
  {/snippet}
</Modal>
