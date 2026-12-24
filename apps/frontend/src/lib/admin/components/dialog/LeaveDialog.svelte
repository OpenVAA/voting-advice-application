<!--@component

# Leave dialog

Holds navigations away from a page with unsaved work, and asks in a destructive `ConfirmDialog` whether to leave without saving. Render it once for the page or form that holds the work.

- While `isActive()`, a navigation in the application is held and the dialog opens. Cancel stays and calls `keep`; the confirm goes on to where the navigation was going.
- Closing or reloading the tab uses the browser's own prompt, and Log out asks about the unsaved work first. See `holdUnsavedNavigation`.

### Properties

- `title`: the question.
- `confirmLabel`: the text of the button that leaves.
- `confirmTestId`: the test id of that button.

### Callbacks

- `isActive`: whether the page holds unsaved work. It must not throw and must not write state.
- `keep`: focuses the unsaved work, called when the user chose to stay.
- `onDiscard`: called when Log out discards the unsaved work.

### Snippet Props

- `children`: what leaving loses.

### Bindable functions

- `follow`: goes to an address without asking.

### Usage

```tsx
<LeaveDialog
  isActive={() => dirty && !saving}
  keep={focusSave}
  title={t('adminApp.questions.editor.leave.title')}
  confirmLabel={t('adminApp.questions.editor.leave.confirm')}
  confirmTestId="admin-question-editor-leave-confirm">
  <p>{t('adminApp.questions.editor.leave.body')}</p>
</LeaveDialog>
```
-->

<script lang="ts">
  import { holdUnsavedNavigation } from '#lib/components/preventNavigation/index.ts';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import type { HeldLeave } from '#lib/components/preventNavigation/index.ts';
  import type { LeaveDialogProps } from './LeaveDialog.type';

  let { isActive, keep, onDiscard, title, confirmLabel, confirmTestId, children }: LeaveDialogProps = $props();

  let dialogRef = $state<ConfirmDialog | undefined>();
  /** Where the held navigation was going. */
  let pendingLeave: HeldLeave | null = null;
  /** Whether the user chose to leave without saving. */
  let leaving = false;

  const guard = holdUnsavedNavigation({
    isActive: () => isActive(),
    ask: (leave) => {
      pendingLeave = leave;
      dialogRef?.openModal();
    },
    keep: () => keep(),
    discard: () => onDiscard?.()
  });

  /** Go to an address without asking about the unsaved work. */
  export function follow(leave: HeldLeave): void {
    guard.follow(leave);
  }

  function handleClose(): void {
    const target = leaving ? pendingLeave : null;
    pendingLeave = null;
    leaving = false;
    if (target) guard.follow(target);
    else keep();
  }
</script>

<!-- bind: keep — dialogRef is a $state single ref; opened by the guard -->
<ConfirmDialog
  bind:this={dialogRef}
  destructive
  {title}
  {confirmLabel}
  {confirmTestId}
  onConfirm={() => {
    leaving = true;
  }}
  onClose={handleClose}>
  {@render children?.()}
</ConfirmDialog>
