<!--@component

# Answer saving popup

A non-modal popup below the header, pointing at the menu button, that asks the voter whether to save their answers on the device. It is the light form of `AnswerSavingPage`: the page stays usable, and the popup says that the choice can be changed in the menu.

- It opens on the question pages while the voter has not chosen, once there are questions and no modal popup is open.
- Choosing, here or in the menu, closes it for good. Escape and the close button close it until the voter next comes to the questions.
- It never takes focus when it opens. A polite live region outside it announces the question. Closing it from inside moves focus to the page's heading.

Render it inside the header, which it is positioned against.

### Dynamic component

Accesses `VoterContext`.

### Settings

- `answerSaving.prompt`: The popup is shown only when this is `popup`.
- `answerSaving.expireFrom`, `answerSaving.expireAfterDays`: When saved answers are removed, which the popup tells unless it is never.

### Tracking events

- `answerSaving_shown`: each time the popup opens, with `from: 'popup'`
- `answerSaving_chosen`: with the choice, through the voter context

### Usage

```tsx
<AnswerSavingPopup />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { ROUTE } from '#lib/routes/index.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import { page } from '$app/state';
  import { ANSWER_EXPIRY_KEYS, answerExpiryText } from './answerExpiryText';
  import type { AnswerSavingChoice } from '#lib/contexts/voter/answerSavingState.svelte.ts';

  const voterCtx = getVoterContext();
  const { answerSaving, popupQueue, t, track } = voterCtx;
  const uid = $props.id();
  const announcer = createLiveAnnouncer();

  const isOnQuestions = $derived(!!page.route.id?.startsWith(ROUTE.Questions));

  let dismissed = $state(false);
  $effect(() => {
    if (!isOnQuestions) dismissed = false;
  });

  /** The popup's box, while it is open. */
  let popup = $state<HTMLElement>();

  // The questions are also what keeps the popup out of the server's HTML, where the voter's stored choice is unknown.
  const isOpen = $derived(
    voterCtx.appSettings.answerSaving.prompt === 'popup' &&
      isOnQuestions &&
      voterCtx.opinionQuestions.length > 0 &&
      !answerSaving.choice &&
      !dismissed &&
      !popupQueue.current
  );

  const statusText = $derived(
    t(answerSaving.savesToDevice ? 'components.answerSaving.popup.saved' : 'components.answerSaving.popup.notSaved')
  );

  $effect(() => {
    const opened = isOpen;
    untrack(() => {
      if (opened) track('answerSaving_shown', { from: 'popup' });
      announcer.announce(
        opened
          ? [t('components.answerSaving.ask.title'), statusText, t('components.answerSaving.changeLater')].join(' ')
          : ''
      );
    });
  });

  function choose(choice: AnswerSavingChoice): void {
    answerSaving.choose(choice, 'popup');
    focusNavigationTarget();
  }

  function dismiss(): void {
    dismissed = true;
    focusNavigationTarget();
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !isOpen) return;
    // Pressed elsewhere on the page, Escape leaves focus where it is.
    if (popup?.contains(document.activeElement)) dismiss();
    else dismissed = true;
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
  <div
    bind:this={popup}
    role="group"
    aria-labelledby="{uid}-title"
    class="bg-base-100 text-base-content border-md p-md mx-md absolute start-0 top-full z-10 max-w-sm rounded-md border-[var(--line-color)] text-sm shadow-xl"
    data-header-overlay
    data-testid="voter-answer-saving-popup">
    <span
      aria-hidden="true"
      class="bg-base-100 border-s-md border-t-md absolute start-10 -top-8 size-16 rotate-45 border-[var(--line-color)]"
    ></span>
    <div class="relative">
      <Button
        onclick={dismiss}
        variant="icon"
        icon="close"
        text={t('common.close')}
        class="-end-md -top-md absolute"
        data-testid="voter-answer-saving-popup-close" />
      <p id="{uid}-title" class="pe-48 font-bold">{t('components.answerSaving.ask.title')}</p>
      <p class="mt-sm">{statusText}</p>
      <p class="mt-sm text-secondary">
        {answerExpiryText(t, answerSaving.expiry, ANSWER_EXPIRY_KEYS)}
        {t('components.answerSaving.changeLater')}
      </p>
      <div class="mt-md gap-sm flex flex-wrap justify-end">
        <Button
          onclick={() => choose('session')}
          text={t('components.answerSaving.ask.dontSave')}
          class="w-auto"
          data-testid="voter-answer-saving-dont-save" />
        <Button
          variant="main"
          onclick={() => choose('device')}
          text={t('components.answerSaving.ask.save')}
          class="w-auto"
          data-testid="voter-answer-saving-save" />
      </div>
    </div>
  </div>
{/if}
<span class="sr-only" role="status" data-testid="voter-answer-saving-popup-status">{announcer.message}</span>
