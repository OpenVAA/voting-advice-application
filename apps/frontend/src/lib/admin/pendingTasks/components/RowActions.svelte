<!--@component

# Row actions

The actions of one pending-tasks row that resolve it on its own, for a user who may resolve a row of its kind. Nothing is rendered for anyone else.

- A requested-parent group: Resolve, which opens the dialog that links, creates or rejects.
- An unconfirmed party: Confirm; Merge, which moves its nominations under a party chosen from the others and removes it; and Remove, with an optional reason shown to the contestants. Remove is not offered when the election requires a party, since a nomination under it would be left without one.
- An unconfirmed nomination: Confirm, saying that voters see it once the contestant and its party are confirmed.
- A name change: Approve, showing the current and the requested names, and Reject, with an optional reason.
- Confirm, Remove, Approve and Reject ask inline beside the row; Merge asks in a dialog, which holds its choice; until a party is chosen its Merge stays in the Tab order marked unavailable, described by the sentence above it that asks for a choice, and a press of it moves focus to the list. Each hands one action to `onSubmit`.

### Properties

- `row`: the queue row.
- `parents`: the project's parties and alliances, or null when they could not be read.
- `mayResolve`: whether the user may resolve this row.
- `onSubmit`: sends one action.
- `onResolve`: opens the dialog that resolves a group.
- `pending`: whether an action is being applied. @default false
- Any valid attributes of a `<div>` element.

The controls carry the test ids `admin-pending-tasks-row-resolve`, `-confirm`, `-merge`, `-delete`, `-approve` and `-reject-name`, the inline prompts their own followed by `-prompt`, `-confirm` and `-cancel`, the reasons `-delete-reason` and `-reject-name-reason`, and the merge dialog `-merge-dialog`, `-merge-parent`, `-merge-reason`, `-merge-confirm` and `-merge-cancel`.

### Usage

```tsx
<RowActions {row} parents={data.parents} mayResolve={mayResolveRow(row, data.mayResolve)} onSubmit={submitOne} onResolve={openResolve} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { namesText, nameText } from '../subject';
  import type { NominationAction, PendingTask } from '@openvaa/app-shared';
  import type { RowActionsProps } from './RowActions.type';

  let { row, parents, mayResolve, onSubmit, onResolve, pending = false, ...restProps }: RowActionsProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const TEST_ID = 'admin-pending-tasks-row';
  /** The longest reason the database takes. */
  const MAX_REASON_LENGTH = 1000;

  const uid = $props.id();

  type ProvisionalRow = Extract<PendingTask, { kind: 'provisional' }>;

  let mergeRef = $state<Modal | undefined>();
  let mergeChoice = $state('');
  let deleteReason = $state('');
  let rejectReason = $state('');

  const noName = $derived(t('adminApp.pendingTasks.noName'));

  /** The parties a provisional party can merge into: those of its type, but itself. */
  const mergeChoices = $derived.by(() => {
    if (row.kind !== 'provisional' || !parents) return null;
    const list = row.entity_type === 'alliance' ? parents.alliance : parents.organization;
    return list.filter(({ id }) => id !== row.entity_id);
  });

  /** A reason field, trimmed, or nothing when it is blank. */
  function reasonOf(text: string): { reason?: string } {
    const trimmed = text.trim();
    return trimmed ? { reason: trimmed } : {};
  }

  async function send(action: NominationAction): Promise<void> {
    await onSubmit(action);
  }

  function openMerge(): void {
    mergeChoice = '';
    mergeRef?.openModal();
  }

  function merge(provisional: ProvisionalRow): void {
    if (!mergeChoice) return;
    mergeRef?.closeModal();
    send({
      action: 'merge',
      id: provisional.nomination_id,
      version: provisional.version,
      parent_entity_id: mergeChoice
    });
  }
</script>

{#snippet reasonField(id: string, testId: string, value: string, onInput: (value: string) => void)}
  <div class="gap-xs flex flex-col">
    <label for={id} class="font-bold">{t('adminApp.pendingTasks.row.reason')}</label>
    <textarea
      {id}
      class="textarea textarea-bordered w-full"
      maxlength={MAX_REASON_LENGTH}
      rows="2"
      {value}
      oninput={(event) => onInput(event.currentTarget.value)}
      data-testid={testId}></textarea>
  </div>
{/snippet}

{#if mayResolve}
  <div {...concatClass(restProps, 'gap-sm flex flex-col items-start')}>
    {#if row.kind === 'requested-party' || row.kind === 'requested-alliance'}
      <Button
        type="button"
        text={t('adminApp.pendingTasks.row.resolve')}
        disabled={pending}
        onclick={() => onResolve(row)}
        data-testid="{TEST_ID}-resolve" />
    {:else if row.kind === 'provisional'}
      {@const provisional = row}
      <ButtonWithConfirmation
        confirmationType="inline"
        text={t('adminApp.pendingTasks.row.confirm')}
        modalTitle={t('adminApp.pendingTasks.row.confirmPartyPrompt')}
        confirmLabel={t('adminApp.pendingTasks.row.confirm')}
        disabled={pending}
        onConfirm={() => send({ action: 'confirm', id: provisional.nomination_id, version: provisional.version })}
        data-testid="{TEST_ID}-confirm">
        <p>{t('adminApp.pendingTasks.row.confirmPartyBody')}</p>
      </ButtonWithConfirmation>
      <Button
        type="button"
        text={t('adminApp.pendingTasks.row.merge')}
        disabled={pending}
        onclick={openMerge}
        data-testid="{TEST_ID}-merge" />
      {#if !provisional.parent_required}
        <ButtonWithConfirmation
          confirmationType="inline"
          color="warning"
          text={t('adminApp.pendingTasks.row.delete')}
          modalTitle={t('adminApp.pendingTasks.row.deletePrompt')}
          confirmLabel={t('adminApp.pendingTasks.row.delete')}
          disabled={pending}
          onCancel={() => (deleteReason = '')}
          onConfirm={() =>
            send({
              action: 'delete',
              id: provisional.nomination_id,
              version: provisional.version,
              ...reasonOf(deleteReason)
            })}
          data-testid="{TEST_ID}-delete">
          <p>{t('adminApp.pendingTasks.row.deleteBody')}</p>
          {@render reasonField(
            `${uid}-delete-reason`,
            `${TEST_ID}-delete-reason`,
            deleteReason,
            (value) => (deleteReason = value)
          )}
        </ButtonWithConfirmation>
      {/if}

      <!-- bind: keep — mergeRef is a $state single ref; read in event handlers -->
      <Modal
        bind:this={mergeRef}
        title={t('adminApp.pendingTasks.row.mergeTitle', { name: nameText(provisional.name, ctx.locale, noName) })}
        closeOnBackdropClick={false}
        data-testid="{TEST_ID}-merge-dialog">
        <div class="gap-md flex flex-col">
          <p>{t('adminApp.pendingTasks.row.mergeBody')}</p>
          {#if mergeChoices}
            <div class="gap-xs flex flex-col">
              <label for="{uid}-merge-parent" class="font-bold">{t('adminApp.pendingTasks.row.mergeParent')}</label>
              <select
                id="{uid}-merge-parent"
                class="select select-bordered w-full"
                required
                bind:value={mergeChoice}
                data-testid="{TEST_ID}-merge-parent">
                <option value="">{t('adminApp.pendingTasks.resolve.choose')}</option>
                {#each mergeChoices as choice (choice.id)}
                  <option value={choice.id}>{nameText(choice.name, ctx.locale, noName)}</option>
                {/each}
              </select>
            </div>
          {:else}
            <p class="text-error">{t('adminApp.pendingTasks.resolve.parentsFailed')}</p>
          {/if}
        </div>
        {#snippet actions()}
          <div class="flex w-full flex-col items-center">
            {#if mergeChoices && !mergeChoice}
              <p id="{uid}-merge-reason" class="mb-md text-center" data-testid="{TEST_ID}-merge-reason">
                {t('adminApp.pendingTasks.chooseFirst')}
              </p>
            {/if}
            <Button
              type="button"
              variant="main"
              text={t('adminApp.pendingTasks.row.mergeConfirm')}
              disabled={pending || !mergeChoice}
              disabledReasonId={mergeChoices && !mergeChoice ? `${uid}-merge-reason` : undefined}
              onDisabledPress={() => document.getElementById(`${uid}-merge-parent`)?.focus()}
              onclick={() => merge(provisional)}
              data-testid="{TEST_ID}-merge-confirm" />
            <Button
              type="button"
              text={t('adminApp.pendingTasks.bulk.cancel')}
              onclick={() => mergeRef?.closeModal()}
              data-testid="{TEST_ID}-merge-cancel" />
          </div>
        {/snippet}
      </Modal>
    {:else if row.kind === 'unconfirmed'}
      {@const nomination = row}
      <ButtonWithConfirmation
        confirmationType="inline"
        text={t('adminApp.pendingTasks.row.confirm')}
        modalTitle={t('adminApp.pendingTasks.row.confirmNominationPrompt')}
        confirmLabel={t('adminApp.pendingTasks.row.confirm')}
        disabled={pending}
        onConfirm={() => send({ action: 'confirm', id: nomination.nomination_id, version: nomination.version })}
        data-testid="{TEST_ID}-confirm">
        <p>{t('adminApp.pendingTasks.row.confirmNominationBody')}</p>
      </ButtonWithConfirmation>
    {:else}
      {@const request = row}
      <ButtonWithConfirmation
        confirmationType="inline"
        text={t('adminApp.pendingTasks.row.approve')}
        modalTitle={t('adminApp.pendingTasks.row.approvePrompt')}
        confirmLabel={t('adminApp.pendingTasks.row.approve')}
        disabled={pending}
        onConfirm={() =>
          send({
            action: 'approve-name',
            request_id: request.request_id,
            request_version: request.request_version,
            entity_version: request.entity_version
          })}
        data-testid="{TEST_ID}-approve">
        <dl class="gap-x-sm grid grid-cols-[auto_1fr]">
          <dt class="font-bold">{t('adminApp.pendingTasks.columns.currentName')}</dt>
          <dd>{namesText(request.current, ctx.locale, noName)}</dd>
          <dt class="font-bold">{t('adminApp.pendingTasks.columns.newName')}</dt>
          <dd>{namesText(request.requested, ctx.locale, noName)}</dd>
        </dl>
      </ButtonWithConfirmation>
      <ButtonWithConfirmation
        confirmationType="inline"
        color="warning"
        text={t('adminApp.pendingTasks.row.rejectName')}
        modalTitle={t('adminApp.pendingTasks.row.rejectNamePrompt')}
        confirmLabel={t('adminApp.pendingTasks.row.rejectName')}
        disabled={pending}
        onCancel={() => (rejectReason = '')}
        onConfirm={() =>
          send({
            action: 'reject-name',
            request_id: request.request_id,
            request_version: request.request_version,
            ...reasonOf(rejectReason)
          })}
        data-testid="{TEST_ID}-reject-name">
        {@render reasonField(
          `${uid}-reject-reason`,
          `${TEST_ID}-reject-name-reason`,
          rejectReason,
          (value) => (rejectReason = value)
        )}
      </ButtonWithConfirmation>
    {/if}
  </div>
{/if}
