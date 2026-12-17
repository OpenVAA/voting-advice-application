<!--@component

# Admin dialog

A modal dialog of the Admin App: the shared `Modal`'s native `<dialog>` with the admin action row, a hold while its confirm runs, a refusal banner and the return of focus to the element that opened it.

- The title names the dialog and is shown as its heading.
- Initial focus goes to `autofocusId`, else to the body's first control, else to the primary button.
- Escape closes the dialog; a backdrop click does not, unless `closeOnBackdropClick` is set.
- On close, focus returns to the element that had it when `openModal` was called, if that element is still in the document.
- While a confirm's promise or the caller's `pending` is up, the dialog holds open, the primary button shows loading and Cancel is disabled.
- A refusal, returned by `onConfirm` or given as `error`, is shown in an error banner at the top of the body, and the dialog stays open. Opening the dialog again clears a returned refusal.
- The box is as tall as its content, up to the window's limit. The actions stay in view: a body taller than the box allows shrinks and scrolls. A body child that should give up height before the body scrolls is a `min-h-0` flex column, or carries `min-h-0` and its own overflow.

### Properties

- `title`: the title of the dialog.
- `boxClass`: classes added to the dialog box, such as its width.
- `confirmLabel`: the text of the default primary button.
- `confirmColor`: `warning` for a destructive action.
- `confirmDisabled`: whether the primary button is disabled. Default: `false`
- `confirmDisabledReasonId`: the id of the sentence saying why the primary button is disabled.
- `confirmType`: the primary button's type. Default: `'button'`
- `confirmForm`: the id of the form a `submit` primary button submits.
- `pending`: whether an action the caller runs is pending. Default: `false`
- `error`: a refusal the caller reports.
- `autofocusId`: the id of the element to focus when the dialog opens.
- `closeOnBackdropClick`: whether a backdrop click closes the dialog. Default: `false`
- `isOpen`: whether the dialog is open, bindable.
- `confirmId`, `cancelId`, `confirmTestId`, `cancelTestId`: the ids and test ids of the two buttons.
- Any valid attributes of a `<dialog>` element, `data-testid` included.

### Callbacks

- `onConfirm`: called by the primary button; a string result is a refusal, anything else closes the dialog.
- `onOpen`, `onClose`: called when the dialog opens and closes.

### Snippet Props

- `children`: the body.
- `actions`: an action row replacing the default one.

### Bindable functions

- `openModal`: opens the dialog.
- `closeModal`: closes the dialog, even while it is held open.

### Usage

```tsx
<Button text={t('adminApp.parties.create')} onclick={() => dialog?.openModal()} />
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.parties.createTitle')}
  confirmLabel={t('adminApp.parties.create')}
  onConfirm={create}
  data-testid="admin-create-party-dialog">
  <FormField kind="text" label={t('adminApp.parties.name')} bind:value={name} />
</AdminDialog>
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { StatusBanner } from '../statusBanner';
  import type { AdminDialogConfirmResult, AdminDialogProps } from './AdminDialog.type';

  let {
    title,
    boxClass = '',
    children,
    actions: actionsSnippet,
    confirmLabel = '',
    onConfirm,
    confirmColor,
    confirmDisabled = false,
    confirmDisabledReasonId,
    confirmType = 'button',
    confirmForm,
    pending = false,
    error,
    autofocusId,
    closeOnBackdropClick = false,
    isOpen = $bindable(false),
    onOpen,
    onClose,
    confirmId,
    cancelId,
    confirmTestId,
    cancelTestId,
    ...restProps
  }: AdminDialogProps = $props();

  const { t } = getAppContext();

  let modalRef: Modal | undefined = $state(undefined);
  let internalPending = $state(false);
  let refusal = $state('');
  let attempt = $state(0);
  let opener: Element | null = null;

  const isPending = $derived(pending || internalPending);
  const bannerMessage = $derived(refusal || error || '');

  /** Open the dialog, remembering the element that has focus so that it gets it back on close. */
  export function openModal(): void {
    opener = document.activeElement;
    refusal = '';
    attempt += 1;
    modalRef?.openModal();
  }

  /** Close the dialog, even while it is held open. */
  export function closeModal(): void {
    modalRef?.closeModal();
  }

  function handleClose(): void {
    const target = opener;
    opener = null;
    if (target instanceof HTMLElement && target.isConnected) target.focus();
    onClose?.();
  }

  async function handleConfirm(): Promise<void> {
    if (!onConfirm || isPending) return;
    refusal = '';
    attempt += 1;
    const result: AdminDialogConfirmResult = onConfirm();
    let outcome: void | string;
    if (result instanceof Promise) {
      internalPending = true;
      try {
        outcome = await result;
      } finally {
        internalPending = false;
      }
    } else {
      outcome = result;
    }
    if (typeof outcome === 'string' && outcome) refusal = outcome;
    else closeModal();
  }
</script>

<!-- bind: keep — modalRef is a $state single ref; bind:isOpen against Modal.isOpen = $bindable(false) -->
<Modal
  bind:this={modalRef}
  bind:isOpen
  {...restProps}
  {title}
  boxClass="flex flex-col {boxClass}"
  {autofocusId}
  {closeOnBackdropClick}
  holdOpen={isPending}
  {onOpen}
  onClose={handleClose}>
  <div class="gap-md relative flex min-h-0 flex-col overflow-y-auto text-start" data-testid="admin-dialog-body">
    {#if bannerMessage}
      <StatusBanner mode="alert" tone="error" message={bannerMessage} dismissKey="{attempt}:{bannerMessage}" />
    {/if}
    {@render children?.()}
  </div>
  {#snippet actions()}
    {#if actionsSnippet}
      {@render actionsSnippet()}
    {:else}
      <div class="flex w-full flex-col items-center">
        <Button
          variant="main"
          text={confirmLabel}
          color={confirmColor}
          type={confirmType}
          form={confirmForm}
          loading={internalPending || pending}
          disabled={confirmDisabled}
          disabledReasonId={confirmDisabled ? confirmDisabledReasonId : undefined}
          id={confirmId}
          onclick={handleConfirm}
          data-testid={confirmTestId} />
        <Button
          type="button"
          text={t('common.cancel')}
          disabled={isPending}
          id={cancelId}
          onclick={closeModal}
          data-testid={cancelTestId} />
      </div>
    {/if}
  {/snippet}
</Modal>
