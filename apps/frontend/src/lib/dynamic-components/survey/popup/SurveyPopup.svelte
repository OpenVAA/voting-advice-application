<!--
@component Show a popup asking for user feedback.

### Properties

- Any valid properties of an `<Alert>` component.

### Usage

```tsx
<FeedbackPopup/>
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Alert } from '#lib/components/alert/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { SurveyButton } from '..';
  import type { SurveyPopupProps } from './SurveyPopup.type';

  let { ...restProps }: SurveyPopupProps = $props();

  const CLOSE_DELAY = 1500;
  const { t } = getComponentContext();
  let closeTimeout: NodeJS.Timeout | undefined;
  onDestroy(() => {
    if (closeTimeout) clearTimeout(closeTimeout);
  });

  let alertRef: Alert;

  function onClick() {
    closeTimeout = setTimeout(() => {
      alertRef?.closeAlert();
    }, CLOSE_DELAY);
  }
</script>

<!-- bind: keep — alertRef is plain let Alert; single ref read in onClick callback -->
<Alert bind:this={alertRef} title={t('dynamic.survey.title')} data-testid="survey-popup" {...restProps}>
  <div class="justify-self-stretch">
    <h3 class="mb-sm mt-0 text-center" lang={overrideLang('dynamic.survey.popupTitle')}>
      {t('dynamic.survey.popupTitle')}
    </h3>
  </div>
  {#snippet actions()}
    <div>
      <SurveyButton {onClick} variant="main" />
      <p class="small-info my-sm" lang={overrideLang('dynamic.survey.popupInfo')}>{t('dynamic.survey.popupInfo')}</p>
      <Button onclick={() => alertRef?.closeAlert()} text={t('common.thanksNo')} color="warning" class="mx-auto" />
    </div>
  {/snippet}
</Alert>
