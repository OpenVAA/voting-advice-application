<!--
@component Show a form for sending feedback.

### Dynamic component

Accesses the `AppContext` and the `FeedbackWriter` api.

### Properties

- `showActions`: Whether to show the standard action buttons below the feedback form. Default: `true`
- `variant`: The layout variant of the feedback form. Default: `'default'`
- Any valid attributes of a `<form>` element.

### Bindable properties

- `canSubmit`: Bind to this to know whether the feedback can be submitted, i.e. the user has entered something. Default: `false`
- `status`: Bind to this to access the status of the feedback form. Default: `'default'`
- `submit`: Submit the feedback, or close the form once it has been sent or sending failed, without sending again.
- `reset`: Reset the form so that if the user opens it again, they can fill new feedback. You should call this when closing any modal containing the feedback.

### Callback Props

- `onCancel`: Called when the user clicks the cancel button or the submit button again after submitting or an error, indicating that the form should close.
- `onError`: Called when there is an error sending the feedback.
- `onSent`: Called when the feedback is successfully sent.

### Accessibility

The description has a visible label, a limit of 4,000 characters and a counter of the characters left that describes it. Sending and sent are announced in a polite status region, which takes focus when the form is submitted, because the pressed button is disabled while sending. When sending fails or does not finish within five seconds, the form shows a `SendFallback` at once: an alert that takes focus, the text in a readonly field, a Copy button and an email link whose body begins with the rating and the text. Try again below it sends the kept rating and text once more and moves focus to the status region; since feedback carries no retry token, a retry after a timeout may store the feedback twice. A submission of the form never navigates.

### Tracking events

- `feedback_sent`: Feedback is successfully sent. Contains the `rating` property only.
- `feedback_error`: There was an error sending the feedback. Contains the `rating` property only.

### Usage

```tsx
<script lang="ts">
  let reset: () => void;
  function close() {
    // Also hide the feedback somehow
    reset();
  }
</script>
<Feedback bind:reset onCancel={close} onSent={close}/>
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { CountedTextarea } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { SendFallback } from '#lib/dynamic-components/sendFallback/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { getEmailUrl } from '#lib/utils/email.ts';
  import type { FeedbackProps } from './Feedback.type';

  let {
    showActions = true,
    status = $bindable('default'),
    variant = 'default',
    canSubmit = $bindable(false),
    onCancel = undefined,
    onError = undefined,
    onSent = undefined,
    ...restProps
  }: FeedbackProps = $props();

  /**
   * How long a send may take before the form shows the error state.
   */
  const ERROR_TIMEOUT = 5000;
  /**
   * The maximum rating for the feedback form with the minimum being 1.
   */
  const MAX_RATING = 5;
  /**
   * The most characters the description takes.
   */
  const DESCRIPTION_MAX = 4000;

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { sendFeedback, setFeedbackStatus, t, track } = ctx;
  // appSettings is a reactive accessor — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);

  ////////////////////////////////////////////////////////////////////
  // Handle feedback submission
  ////////////////////////////////////////////////////////////////////

  let description = $state('');
  let rating: number | undefined = $state(undefined);
  // svelte-warning: accepted — `variant` only seeds whether the textarea starts expanded; focus toggles the local state from then on.
  // svelte-ignore state_referenced_locally
  let textareaExpanded = $state(variant === 'default');
  let zeroInput: HTMLInputElement | undefined = $state();
  let statusElement: HTMLParagraphElement | undefined = $state();
  /** Counts the sends, so that the settlement of a send the form no longer waits for changes nothing. */
  let attempt = 0;
  let errorTimeout: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => {
    attempt++;
    clearErrorTimeout();
  });

  $effect(() => {
    canSubmit = status !== 'sending' && (rating != null || !!description);
  });

  /**
   * Submit the feedback, or close the form once it has been sent or sending failed, without sending again.
   */
  export async function submit(): Promise<void> {
    if (status === 'sent' || status === 'error') {
      onCancel?.();
      return;
    }
    if (status === 'sending') return;
    // Set the user preference so that we won't ask for feedback again.
    setFeedbackStatus('received');
    await send();
  }

  /**
   * Send the rating and the text. Feedback carries no retry token, so a retry after a timeout may store it twice.
   */
  async function send(): Promise<void> {
    status = 'sending';
    const current = ++attempt;
    const timedOut = new Promise<'timeout'>((resolve) => {
      errorTimeout = setTimeout(() => resolve('timeout'), ERROR_TIMEOUT);
    });
    let sent: boolean;
    try {
      const result = await Promise.race([sendFeedback({ description, rating }), timedOut]);
      sent = result !== 'timeout' && result?.type === 'success';
    } catch {
      sent = false;
    } finally {
      clearErrorTimeout();
    }
    if (current !== attempt) return;
    if (sent) {
      track('feedback_sent', { rating });
      status = 'sent';
      onSent?.();
    } else {
      track('feedback_error', { rating });
      status = 'error';
      onError?.();
    }
  }

  /**
   * Send the kept rating and text again.
   */
  function retry(): void {
    // The pressed button is removed while sending, which would drop the focus.
    statusElement?.focus();
    send();
  }

  /**
   * Reset the form so that if the user opens it again, they can fill new feedback. You should call this when closing any modal containing the feedback.
   */
  export function reset() {
    attempt++;
    clearErrorTimeout();
    rating = undefined;
    description = '';
    status = 'default';
    if (zeroInput) zeroInput.checked = true;
  }

  /**
   * Clear the error timeout.
   */
  function clearErrorTimeout() {
    if (errorTimeout) clearTimeout(errorTimeout);
    errorTimeout = undefined;
  }

  /**
   * Handle a submission of the form: never navigate, and send when there is something to send.
   */
  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (!canSubmit) return;
    // The pressed button is natively disabled while sending, which would drop the focus.
    if (status === 'default') statusElement?.focus();
    submit();
  }

  const emailSubject = $derived(t('feedback.error.emailSubject', { appName: t('dynamic.appName') }));
  const ratingLines = $derived(
    rating == null ? [] : [t('feedback.rating.valueLabel', { rating, ratingMax: MAX_RATING })]
  );
  const statusText = $derived(
    status === 'sending' ? t('feedback.sending') : status === 'sent' ? t('feedback.thanks') : ''
  );
</script>

<form data-testid="feedback-form" {onsubmit} {...concatClass(restProps, 'grid justify-items-stretch gap-lg')}>
  <!-- Rating -->
  <fieldset class="flex justify-center">
    <legend class="mb-md w-full text-center" class:sr-only={variant === 'compact'}>
      {t('feedback.rating.label')}
    </legend>
    <div class="rating">
      <!-- bind: keep — zeroInput is $state(); single ref read in reset() -->
      <input
        bind:this={zeroInput}
        onclick={() => (rating = undefined)}
        aria-label={t('feedback.rating.valueLabel', { rating: 0, ratingMax: MAX_RATING })}
        value={0}
        type="radio"
        name="rating"
        disabled={status !== 'default'}
        checked
        class="rating-hidden" />
      {#each Array.from({ length: MAX_RATING }, (_, i) => i + 1) as value}
        <input
          onclick={() => (rating = value)}
          aria-label={t('feedback.rating.valueLabel', { rating: value, ratingMax: MAX_RATING })}
          {value}
          type="radio"
          name="rating"
          disabled={status !== 'default'}
          data-testid="feedback-rating-{value}"
          class="mask mask-star-2 bg-primary" />
      {/each}
    </div>
  </fieldset>

  {#if status !== 'error'}
    <!-- Description textarea -->
    <!-- bind: keep — CountedTextarea.value is $bindable; description is $state('') -->
    <CountedTextarea
      bind:value={description}
      label={t('feedback.description.label')}
      maxlength={DESCRIPTION_MAX}
      counterText={(remaining) => t('feedback.description.counter', { remaining })}
      onfocus={() => (textareaExpanded = true)}
      readonly={status !== 'default'}
      placeholder={t('feedback.description.placeholder')}
      data-testid="feedback-description"
      class={textareaExpanded ? 'h-[1rem] min-h-[6rem] resize-y' : 'h-[1rem] resize-none'} />

    <!-- Email info -->
    {#if variant !== 'compact' && appSettings.admin.email}
      <p class="text-center">
        {t('feedback.emailIntro')}
        <a href={getEmailUrl({ subject: emailSubject, to: appSettings.admin.email }).href} class="underline"
          >{appSettings.admin.email}</a
        >.
      </p>
    {/if}
  {:else}
    <SendFallback
      message={appSettings.admin.email
        ? `${t('feedback.error.message')} ${t('feedback.error.emailIntro')}`
        : t('feedback.error.message')}
      text={description}
      extra={ratingLines}
      to={appSettings.admin.email}
      subject={emailSubject}
      messageLabel={t('feedback.description.label')} />
    <Button type="button" onclick={retry} text={t('support.retry')} class="mx-auto" data-testid="feedback-retry" />
  {/if}

  <p bind:this={statusElement} role="status" tabindex="-1" class="sr-only" data-testid="feedback-status">
    {statusText}
  </p>

  <!-- Actions -->
  {#if showActions}
    <div class="flex w-full flex-col items-center">
      <Button
        type="submit"
        disabled={!canSubmit}
        variant="main"
        data-testid="feedback-submit"
        data-status={status}
        text={status === 'sent'
          ? t('feedback.thanks')
          : status === 'sending'
            ? t('feedback.sending')
            : status === 'error'
              ? t('common.close')
              : t('feedback.send')} />
      <Button
        type="button"
        onclick={() => onCancel?.()}
        disabled={status !== 'default'}
        color="warning"
        data-testid="feedback-cancel"
        text={t('common.cancel')} />
    </div>
  {/if}
</form>
