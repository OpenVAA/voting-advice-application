<!--
@component A button which asks the user to confirm before the action is executed, inline, in place of the button.

Use it where the question should stay beside what it concerns and the rest of the page in view: for a destructive action on one item among several shown together, such as a card in a list, and, in the Voter and Contestant Apps, for one on the user's own data, such as clearing the voter's bookmarks on the bookmarks page.

### Properties

- `modalTitle`: The question the confirmation asks, shown in place of the button.
- `onConfirm`: Callback triggered when the user confirms the action.
- `onCancel`: Callback triggered when the user cancels the action.
- `cancelLabel`: The label for the cancel button. @default t('common.cancel')
- `confirmLabel`: The label for the confirm button. @default t('common.continue')
- `open`: Bindable. Whether the prompt is shown in place of the button. @default false
- Any valid properties of a `<Button>` component except `href`, `onclick`, `disabledReason` and `onDisabledPress`.

### Confirmation

Pressing the button replaces it with a warning that asks `modalTitle`, followed by Confirm and Cancel. Confirm has the button's `icon`, `iconPos` and `color`, and is described by the question.

- Pressing the button moves focus to Confirm; Cancel closes the prompt and moves focus back to the button.
- While the promise `onConfirm` returns is pending, Confirm shows its loading state and Cancel is disabled. The prompt then closes. Focus moves back to the button when it is still rendered and the caller has put focus nowhere else.
- With a `data-testid` on the button, the prompt, Confirm and Cancel carry it followed by `-prompt`, `-confirm` and `-cancel`.

### Reactivity

Reactivity is not supported for the properties: `variant`, `iconPos`.

### Usage

```tsx
<ButtonWithConfirmation
  bind:open={confirming}
  text="Delete"
  icon="removeFromList"
  color="warning"
  modalTitle="Delete this nomination?"
  confirmLabel="Delete"
  onConfirm={deleteNomination} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Warning } from '#lib/components/warning/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { ButtonWithConfirmationProps } from './ButtonWithConfirmation.type';

  let {
    text,
    onConfirm,
    modalTitle,
    onCancel,
    cancelLabel,
    confirmLabel,
    open = $bindable(false),
    icon,
    iconPos,
    color,
    children,
    ...restProps
  }: ButtonWithConfirmationProps = $props();

  const { t } = getComponentContext();

  const promptId = $props.id();
  const testId = $derived(restProps['data-testid'] as string | undefined);

  /** Whether the promise `onConfirm` returned is pending. */
  let confirmPending = $state(false);
  /** Holds the button or the prompt, through which focus is moved between them. */
  let root = $state<HTMLElement | undefined>();

  async function focusOn(part: 'trigger' | 'confirm'): Promise<void> {
    await tick();
    root?.querySelector<HTMLElement>(`[data-confirmation-part="${part}"]`)?.focus();
  }

  async function openPrompt(): Promise<void> {
    open = true;
    await focusOn('confirm');
  }

  async function cancelPrompt(): Promise<void> {
    open = false;
    onCancel?.();
    await focusOn('trigger');
  }

  async function confirmPrompt(): Promise<void> {
    if (confirmPending) return;
    confirmPending = true;
    try {
      await onConfirm();
    } finally {
      confirmPending = false;
      open = false;
      // The caller's action may have moved focus itself, or removed the button.
      await tick();
      if (document.activeElement === document.body) await focusOn('trigger');
    }
  }
</script>

<div class="contents" bind:this={root}>
  {#if open}
    <div class="gap-sm flex w-full flex-col">
      <Warning id={promptId} data-testid={testId ? `${testId}-prompt` : undefined}>
        {modalTitle}
        {@render children?.()}
      </Warning>
      <div class="gap-sm flex flex-wrap">
        <Button
          text={confirmLabel || t('common.continue')}
          {icon}
          {iconPos}
          {color}
          loading={confirmPending}
          aria-describedby={promptId}
          onclick={confirmPrompt}
          data-confirmation-part="confirm"
          data-testid={testId ? `${testId}-confirm` : undefined} />
        <Button
          text={cancelLabel || t('common.cancel')}
          disabled={confirmPending}
          onclick={cancelPrompt}
          data-confirmation-part="cancel"
          data-testid={testId ? `${testId}-cancel` : undefined} />
      </div>
    </div>
  {:else}
    <Button {text} {icon} {iconPos} {color} onclick={openPrompt} data-confirmation-part="trigger" {...restProps} />
  {/if}
</div>
