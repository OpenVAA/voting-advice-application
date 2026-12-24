<!--@component

# Feedback action

The top-bar button that opens the feedback modal, shown while the page's `feedback` action is on.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Usage

```tsx
<FeedbackAction />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';

  // `openFeedbackModal` is a stable rune handle; read `.current` directly.
  const { openFeedbackModal, t } = getAppContext();
  const { topBarSettings } = getLayoutContext();
</script>

{#if topBarSettings.current.actions.feedback === 'show'}
  <Button
    onclick={openFeedbackModal.current}
    variant="icon"
    icon="feedback"
    text={t('feedback.send')}
    data-testid="header-feedback" />
{/if}
