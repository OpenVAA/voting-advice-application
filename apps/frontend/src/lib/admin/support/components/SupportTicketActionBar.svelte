<!--@component

# Support ticket action bar

The bar above the support queue that resolves, reopens, marks as spam or deletes the selected tickets together.

- It names how many tickets are selected, in a polite live region, and takes an optional resolution note, which goes with every action but Delete.
- Resolve, Reopen and Mark as spam call `onResolve` with the status to give the tickets.
- Delete asks first, in a dialog, and calls `onDelete` when confirmed. The bar changes nothing itself.

### Properties

- `rows`: the selected tickets.
- `pending`: whether an action is running, during which Delete does not open its dialog.
- `note`: the resolution note. Bindable.
- `onResolve`: called with the status an admin gives the tickets.
- `onDelete`: called when the admin has confirmed the deletion.
- Any other properties of the `SelectionBar`, `onClear` among them.

The bar carries the test id `admin-support-bulk`, its parts `-count`, `-note`, `-resolve`, `-reopen`, `-spam`, `-delete`, `-delete-dialog`, `-delete-confirm` and `-delete-cancel`.

### Usage

```tsx
<SupportTicketActionBar
  rows={selectedRows}
  {pending}
  bind:note
  onResolve={resolveSelected}
  onDelete={deleteSelected}
  onClear={selection.clear} />
```
-->

<script lang="ts">
  import { SUPPORT_RESOLUTION_NOTE_MAX_LENGTH } from '@openvaa/app-shared';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { SupportTicketActionBarProps } from './SupportTicketActionBar.type';

  let { rows, pending, note = $bindable(), onResolve, onDelete, ...restProps }: SupportTicketActionBarProps = $props();

  const { t } = getAppContext();

  const TEST_ID = 'admin-support-bulk';

  let deleteDialog = $state<ConfirmDialog | undefined>();
</script>

<SelectionBar
  {...restProps}
  label={t('adminApp.support.bulk.label')}
  count={t('adminApp.support.bulk.selected', { count: rows.length })}
  testId={TEST_ID}>
  <FormField
    type="textarea"
    label={t('adminApp.support.bulk.note')}
    hint={t('adminApp.support.bulk.noteHint')}
    maxlength={SUPPORT_RESOLUTION_NOTE_MAX_LENGTH}
    bind:value={note}
    containerProps={{ class: 'w-full' }}
    data-testid="{TEST_ID}-note" />
  <Button
    type="button"
    class="w-auto"
    icon="check"
    text={t('adminApp.support.bulk.resolve')}
    onclick={() => onResolve('resolved')}
    data-testid="{TEST_ID}-resolve" />
  <Button
    type="button"
    class="w-auto"
    icon="replay"
    text={t('adminApp.support.bulk.reopen')}
    onclick={() => onResolve('open')}
    data-testid="{TEST_ID}-reopen" />
  <Button
    type="button"
    class="w-auto"
    icon="hide"
    text={t('adminApp.support.bulk.spam')}
    onclick={() => onResolve('spam')}
    data-testid="{TEST_ID}-spam" />
  <Button
    type="button"
    color="warning"
    class="w-auto"
    icon="trash"
    text={t('adminApp.support.bulk.delete')}
    onclick={() => {
      if (!pending) deleteDialog?.openModal();
    }}
    data-testid="{TEST_ID}-delete" />
</SelectionBar>

<!-- bind: keep — deleteDialog is a $state single ref; opened from the bar -->
<ConfirmDialog
  bind:this={deleteDialog}
  destructive
  title={t('adminApp.support.bulk.deleteTitle')}
  confirmLabel={t('adminApp.support.bulk.deleteConfirm')}
  onConfirm={onDelete}
  confirmTestId="{TEST_ID}-delete-confirm"
  cancelTestId="{TEST_ID}-delete-cancel"
  data-testid="{TEST_ID}-delete-dialog">
  <p>{t('adminApp.support.bulk.deleteBody', { count: rows.length })}</p>
</ConfirmDialog>
