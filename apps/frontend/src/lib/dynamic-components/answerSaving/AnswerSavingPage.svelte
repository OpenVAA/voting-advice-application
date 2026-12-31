<!--@component

# Answer saving page

A page that asks the voter whether to save their answers on the device, or to keep them only until the tab is closed. Choosing records the choice in the voter context, and the parent then shows the page the voter came to.

### Dynamic component

Accesses `VoterContext`.

### Settings

- `answerSaving.expireFrom`, `answerSaving.expireAfterDays`: When saved answers are removed, which the page tells unless it is never.

### Tracking events

- `answerSaving_shown`: when the page is shown, with `from: 'beforeQuestions'`
- `answerSaving_chosen`: with the choice, through the voter context

### Usage

```tsx
<AnswerSavingPage />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import { ANSWER_EXPIRY_KEYS, answerExpiryText } from './answerExpiryText';
  import type { AnswerSavingChoice } from '#lib/contexts/voter/answerSavingState.svelte.ts';

  const { answerSaving, t, track } = getVoterContext();

  onMount(() => track('answerSaving_shown', { from: 'beforeQuestions' }));

  function choose(choice: AnswerSavingChoice): void {
    answerSaving.choose(choice, 'beforeQuestions');
    // The page changes without a navigation, so focus is moved to the new heading here.
    window.scrollTo(0, 0);
    focusNavigationTarget();
  }
</script>

<MainContent title={t('components.answerSaving.ask.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <Icon name="checkCircle" color="primary" class="mx-auto block size-[6.5rem]" />
    </figure>
  {/snippet}

  <p class="text-center">{t('components.answerSaving.ask.content')}</p>
  <p class="text-center">{t('components.answerSaving.ask.sharedDevice')}</p>
  <p class="text-secondary text-center text-sm">
    {answerExpiryText(t, answerSaving.expiry, ANSWER_EXPIRY_KEYS)}
    {t('components.answerSaving.changeLater')}
  </p>

  {#snippet primaryActions()}
    <Button
      onclick={() => choose('device')}
      variant="main"
      icon="save"
      text={t('components.answerSaving.ask.save')}
      data-testid="voter-answer-saving-save" />
    <Button
      onclick={() => choose('session')}
      text={t('components.answerSaving.ask.dontSave')}
      data-testid="voter-answer-saving-dont-save" />
  {/snippet}
</MainContent>
