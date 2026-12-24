<!--@component

# Support ticket action bar

The bar above the support queue that resolves, reopens, marks as spam or deletes the selected tickets together.

- It names how many tickets are selected, in a polite live region, and takes an optional resolution note, which goes with every action but Delete.
- Resolve, Reopen and Mark as spam submit one form to the page's `resolve` action, with the selected tickets and the versions the page listed.
- Delete asks first, in a dialog outside the form, and calls `onDelete` when confirmed. The bar deletes nothing itself.
- With no ticket selected the buttons stay in the Tab order and are described by the count.

### Properties

- `rows`: the selected tickets.
- `pending`: whether an action is running, during which Delete does not open its dialog.
- `note`: the resolution note. Bindable.
- `enhanceResolve`: the submit callback of the form. It cancels a submission made while an action runs.
- `onDelete`: called when the admin has confirmed the deletion.
- Any valid attributes of a `<form>` element.

The bar carries the test id `admin-support-bulk`, its parts `-count`, `-note`, `-resolve`, `-reopen`, `-spam`, `-delete`, `-delete-dialog`, `-delete-confirm` and `-delete-cancel`.

### Usage

```tsx
<SupportTicketActionBar
  rows={selectedRows}
  {pending}
  bind:note
  enhanceResolve={submitAction('resolve')}
  onDelete={deleteSelected} />
```
-->

<script lang="ts">
  import { SUPPORT_RESOLUTION_NOTE_MAX_LENGTH } from '@openvaa/app-shared';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { enhance } from '$app/forms';
  import type { SupportTicketActionBarProps } from './SupportTicketActionBar.type';

  let {
    rows,
    pending,
    note = $bindable(),
    enhanceResolve,
    onDelete,
    ...restProps
  }: SupportTicketActionBarProps = $props();

  const { t } = getAppContext();

  const TEST_ID = 'admin-support-bulk';
  /** The id of the count, which describes the buttons while no ticket is selected. */
  const COUNT_ID = `${TEST_ID}-count`;

  /** The selected tickets as the resolve action takes them. */
  const items = $derived(JSON.stringify(rows.map(({ id, version }) => ({ id, version }))));

  let deleteDialog = $state<ConfirmDialog | undefined>();
</script>

<form {...restProps} method="POST" action="?/resolve" use:enhance={enhanceResolve}>
  <input type="hidden" name="items" value={items} />
  <div
    class="gap-sm flex flex-wrap items-end"
    role="group"
    aria-label={t('adminApp.support.bulk.label')}
    data-testid={TEST_ID}>
    <p id={COUNT_ID} aria-live="polite" class="w-full" data-testid="{TEST_ID}-count">
      {t('adminApp.support.bulk.selected', { count: rows.length })}
    </p>
    <FormField
      type="textarea"
      label={t('adminApp.support.bulk.note')}
      hint={t('adminApp.support.bulk.noteHint')}
      name="note"
      maxlength={SUPPORT_RESOLUTION_NOTE_MAX_LENGTH}
      bind:value={note}
      containerProps={{ class: 'w-full' }}
      data-testid="{TEST_ID}-note" />
    <Button
      type="submit"
      name="status"
      value="resolved"
      class="w-auto"
      text={t('adminApp.support.bulk.resolve')}
      disabled={rows.length === 0}
      disabledReasonId={COUNT_ID}
      data-testid="{TEST_ID}-resolve" />
    <Button
      type="submit"
      name="status"
      value="open"
      class="w-auto"
      text={t('adminApp.support.bulk.reopen')}
      disabled={rows.length === 0}
      disabledReasonId={COUNT_ID}
      data-testid="{TEST_ID}-reopen" />
    <Button
      type="submit"
      name="status"
      value="spam"
      class="w-auto"
      text={t('adminApp.support.bulk.spam')}
      disabled={rows.length === 0}
      disabledReasonId={COUNT_ID}
      data-testid="{TEST_ID}-spam" />
    <Button
      type="button"
      color="warning"
      class="w-auto"
      text={t('adminApp.support.bulk.delete')}
      disabled={rows.length === 0}
      disabledReasonId={COUNT_ID}
      onclick={() => {
        if (!pending) deleteDialog?.openModal();
      }}
      data-testid="{TEST_ID}-delete" />
  </div>
</form>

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
