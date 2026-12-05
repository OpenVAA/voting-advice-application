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
  import { Feedback } from '..';
  import type { SendingStatus } from '..';
  import type { FeedbackPopupProps } from './FeedbackPopup.type';

  let { ...restProps }: FeedbackPopupProps = $props();

  const CLOSE_DELAY = 1500;
  const { t } = getComponentContext();
  let closeTimeout: NodeJS.Timeout | undefined;
  onDestroy(() => {
    if (closeTimeout) clearTimeout(closeTimeout);
  });

  let canSubmit = $state(false);
  let status = $state<SendingStatus>('default');
  let alertRef: Alert;
  let feedbackRef: { reset: () => void; submit: () => Promise<void> };

  function onSent() {
    closeTimeout = setTimeout(() => {
      alertRef?.closeAlert();
      feedbackRef?.reset();
    }, CLOSE_DELAY);
  }
  function onSubmit(): void {
    if (canSubmit) {
      feedbackRef?.submit();
      return;
    }
    alertRef?.closeAlert();
  }
</script>

<!-- bind: keep — alertRef is plain let Alert; single ref read in onSent/onSubmit -->
<Alert bind:this={alertRef} title={t('privacy.title')} data-testid="feedback-popup" {...restProps}>
  <div class="justify-self-stretch">
    <h3 class="mb-lg mt-0 text-center">{t('feedback.popupTitle')}</h3>
    <!-- bind: keep — Pattern 2: Feedback.canSubmit/status are $bindable; bind:this single ref to feedbackRef -->
    <Feedback
      {onSent}
      bind:canSubmit
      bind:status
      bind:this={feedbackRef}
      showActions={false}
      variant="compact"
      class="w-full" />
  </div>
  {#snippet actions()}
    <div>
      <Button
        onclick={onSubmit}
        color={canSubmit ? 'primary' : 'warning'}
        variant={canSubmit ? 'main' : 'normal'}
        text={status === 'sending'
          ? t('feedback.sending')
          : status === 'sent'
            ? t('feedback.thanks')
            : canSubmit
              ? t('feedback.send')
              : t('common.close')}
        class="min-w-full sm:min-w-[12rem]" />
    </div>
  {/snippet}
</Alert>
