<!--@component

# Bulk action bar

The bar above the pending-tasks queue that accepts or rejects the selected rows together.

- It names how many rows are selected, in a polite live region, and offers Accept and Reject, each naming how many of the selected rows it applies to. An action that applies to none is disabled.
- Accept links a requested party or alliance to the one of that name or creates it, confirms an unconfirmed party or nomination, and approves a name change. Reject leaves a requested party's nominations standing alone, removes an unconfirmed party and rejects a name change.
- Either asks first, in a dialog that states what it will do, how many times, and which selected rows it leaves out and why: a requested party whose name matches several, which needs a choice on its row; a row the election requires a party for, which only a link or a merge resolves; and an unconfirmed nomination, which a reject leaves as it is. Reject's dialog takes one optional reason for every row, shown to the contestants.
- Confirming hands the plan to `onApply`; the bar sends nothing itself.

### Properties

- `rows`: the rows of the page.
- `selected`: the ids of the selected rows; an id of a row not on the page is ignored.
- `mayResolve`: which kinds of row the user may resolve; a selected row of another kind is left out, as if it were not selected.
- `onApply`: called with the plan the admin confirmed.
- `pending`: whether an earlier plan is still being applied. @default false
- Any valid attributes of a `<div>` element.

The bar carries the test id `admin-pending-tasks-bulk`, its parts `-count`, `-accept`, `-reject`, `-dialog`, `-counts`, `-skipped`, `-reason`, `-confirm` and `-cancel`.

### Usage

```tsx
<BulkActionBar rows={page.rows} {selected} mayResolve={rights} onApply={apply} pending={applying} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { planBulk } from '../bulkPlan';
  import { BULK_COUNT_KEYS, isAllianceRow, skipReasonKey } from '../labels';
  import { mayResolveRow } from '../resolveRights';
  import { rowSubject } from '../subject';
  import type { BulkCounts, BulkIntent, BulkSkipReason } from '../bulkPlan';
  import type { BulkActionBarProps } from './BulkActionBar.type';

  let { rows, selected, mayResolve, onApply, pending = false, ...restProps }: BulkActionBarProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const TEST_ID = 'admin-pending-tasks-bulk';
  /** The longest reason the database takes. */
  const MAX_REASON_LENGTH = 1000;

  const uid = $props.id();
  const reasonId = `${uid}-reason`;

  const selectedRows = $derived(rows.filter((row) => selected.has(row.id) && mayResolveRow(row, mayResolve)));
  const acceptPlan = $derived(planBulk(selectedRows, 'accept'));
  const rejectPlan = $derived(planBulk(selectedRows, 'reject'));

  let modalRef = $state<Modal | undefined>();
  let intent = $state<BulkIntent>('accept');
  let reason = $state('');

  const plan = $derived(intent === 'accept' ? acceptPlan : rejectPlan);
  const countLines = $derived(
    (Object.keys(BULK_COUNT_KEYS) as Array<keyof BulkCounts>)
      .filter((effect) => plan.counts[effect] > 0)
      .map((effect) => ({ effect, text: t(BULK_COUNT_KEYS[effect], { count: plan.counts[effect] }) }))
  );
  const noName = $derived(t('adminApp.pendingTasks.noName'));

  function subjectOf(rowId: string): string {
    const row = rows.find(({ id }) => id === rowId);
    return row ? rowSubject(row, ctx.locale, noName) : noName;
  }

  function skipReasonOf(rowId: string, why: BulkSkipReason): string {
    const row = rows.find(({ id }) => id === rowId);
    return t(skipReasonKey(why, !!row && isAllianceRow(row)));
  }

  function open(next: BulkIntent): void {
    intent = next;
    reason = '';
    modalRef?.openModal();
  }

  function confirm(): void {
    const confirmed = planBulk(selectedRows, intent, intent === 'reject' ? reason : undefined);
    modalRef?.closeModal();
    if (confirmed.actions.length > 0) onApply(confirmed);
  }
</script>

<div
  {...concatClass(restProps, 'gap-sm flex flex-wrap items-center')}
  role="group"
  aria-label={t('adminApp.pendingTasks.bulk.label')}
  data-testid={TEST_ID}>
  <p aria-live="polite" class="me-auto" data-testid="{TEST_ID}-count">
    {t('adminApp.pendingTasks.bulk.selected', { count: selectedRows.length })}
  </p>
  <Button
    type="button"
    variant="main"
    text={t('adminApp.pendingTasks.bulk.accept', { count: acceptPlan.actions.length })}
    disabled={pending || acceptPlan.actions.length === 0}
    onclick={() => open('accept')}
    data-testid="{TEST_ID}-accept" />
  <Button
    type="button"
    color="warning"
    text={t('adminApp.pendingTasks.bulk.reject', { count: rejectPlan.actions.length })}
    disabled={pending || rejectPlan.actions.length === 0}
    onclick={() => open('reject')}
    data-testid="{TEST_ID}-reject" />
</div>

<!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
<Modal
  bind:this={modalRef}
  title={t(intent === 'accept' ? 'adminApp.pendingTasks.bulk.acceptTitle' : 'adminApp.pendingTasks.bulk.rejectTitle')}
  closeOnBackdropClick={false}
  data-testid="{TEST_ID}-dialog">
  <div class="gap-md flex flex-col">
    <ul class="ps-md list-disc" data-testid="{TEST_ID}-counts">
      {#each countLines as line (line.effect)}
        <li>{line.text}</li>
      {/each}
    </ul>
    {#if plan.skipped.length > 0}
      <div>
        <p class="font-bold">{t('adminApp.pendingTasks.bulk.skippedHeading', { count: plan.skipped.length })}</p>
        <ul class="ps-md list-disc" data-testid="{TEST_ID}-skipped">
          {#each plan.skipped as skip (skip.rowId)}
            <li>
              <span class="font-bold">{subjectOf(skip.rowId)}</span> <span>{skipReasonOf(skip.rowId, skip.why)}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if intent === 'reject'}
      <div class="gap-xs flex flex-col">
        <label for={reasonId} class="font-bold">{t('adminApp.pendingTasks.bulk.reason')}</label>
        <textarea
          id={reasonId}
          class="textarea textarea-bordered w-full"
          maxlength={MAX_REASON_LENGTH}
          rows="3"
          bind:value={reason}
          data-testid="{TEST_ID}-reason"></textarea>
      </div>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      <Button
        type="button"
        variant="main"
        text={t(
          intent === 'accept' ? 'adminApp.pendingTasks.bulk.confirmAccept' : 'adminApp.pendingTasks.bulk.confirmReject'
        )}
        onclick={confirm}
        data-testid="{TEST_ID}-confirm" />
      <Button
        type="button"
        text={t('common.cancel')}
        onclick={() => modalRef?.closeModal()}
        data-testid="{TEST_ID}-cancel" />
    </div>
  {/snippet}
</Modal>
