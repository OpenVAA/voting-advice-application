<!--@component

# Confirm dialog

An `AdminDialog` that asks to confirm one action: its title is the question, its body the consequence and its primary button the caller's confirm label.

- By default the dialog opens with focus on the confirm button.
- `destructive`: the confirm is coloured as a warning and the dialog opens with focus on Cancel.
- `typeToConfirm`: a field asks for the phrase and has focus when the dialog opens. Until the typed text equals the phrase after trimming, case-sensitive, the confirm stays focusable but disabled, described by a sentence saying why, and a press of it does nothing. Opening the dialog again clears the typed text.
- A refusal returned by `onConfirm` is shown at the top of the body and the dialog stays open.

### Properties

- `title`: the question.
- `confirmLabel`: the text of the confirm button.
- `destructive`: whether the action destroys something or cannot be undone. Default: `false`
- `typeToConfirm`: a phrase from the data to type before confirming.
- `confirmTestId`, `cancelTestId`: the test ids of the two buttons.
- Any other property of `AdminDialog` but its action ones, and any valid attribute of a `<dialog>` element, `data-testid` included.

### Callbacks

- `onConfirm`: called by the confirm button; a string result is a refusal, anything else closes the dialog.

### Snippet Props

- `children`: the consequence.

### Bindable functions

- `openModal`: opens the dialog.
- `closeModal`: closes the dialog.

### Usage

```tsx
<Button color="warning" text={t('adminApp.contestants.detach')} onclick={() => dialog?.openModal()} data-testid="admin-detach" />
<ConfirmDialog
  bind:this={dialog}
  destructive
  title={t('adminApp.contestants.detachTitle')}
  confirmLabel={t('adminApp.contestants.detach')}
  onConfirm={detach}
  confirmTestId="admin-detach-confirm">
  <p>{t('adminApp.contestants.detachConsequence', { name })}</p>
</ConfirmDialog>
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import AdminDialog from './AdminDialog.svelte';
  import { FormField } from '../formField';
  import type { ConfirmDialogProps } from './ConfirmDialog.type';

  let {
    children,
    confirmLabel,
    destructive = false,
    typeToConfirm,
    onConfirm,
    ...restProps
  }: ConfirmDialogProps = $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const confirmId = `${uid}-confirm`;
  const cancelId = `${uid}-cancel`;
  const phraseId = `${uid}-phrase`;
  const reasonId = `${uid}-reason`;

  let dialogRef: AdminDialog | undefined = $state(undefined);
  let typed = $state('');

  const confirmDisabled = $derived(typeToConfirm !== undefined && typed.trim() !== typeToConfirm);
  const autofocusId = $derived(typeToConfirm !== undefined ? phraseId : destructive ? cancelId : confirmId);

  /** Open the dialog with the typed text cleared. */
  export function openModal(): void {
    typed = '';
    dialogRef?.openModal();
  }

  /** Close the dialog. */
  export function closeModal(): void {
    dialogRef?.closeModal();
  }
</script>

<!-- bind: keep — dialogRef is a $state single ref; read in the exported functions -->
<AdminDialog
  bind:this={dialogRef}
  {...restProps}
  {confirmLabel}
  {onConfirm}
  confirmColor={destructive ? 'warning' : undefined}
  {confirmDisabled}
  confirmDisabledReasonId={confirmDisabled ? reasonId : undefined}
  {confirmId}
  {cancelId}
  {autofocusId}>
  {@render children?.()}
  {#if typeToConfirm !== undefined}
    <FormField
      type="text"
      id={phraseId}
      label={t('adminApp.components.confirmDialog.typeToConfirm.label', { phrase: typeToConfirm })}
      autocomplete="off"
      spellcheck={false}
      bind:value={typed} />
    <p id={reasonId} class="small-info">{t('adminApp.components.confirmDialog.typeToConfirm.reason')}</p>
  {/if}
</AdminDialog>
