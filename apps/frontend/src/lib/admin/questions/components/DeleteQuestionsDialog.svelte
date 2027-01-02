<!--@component

# Delete questions dialog

Asks whether to delete one or more questions with the answers to them, and deletes them.

- One question is confirmed by typing its external id or its name, several by typing how many they are.
- For one published question the dialog offers to unpublish it instead.
- While the answer counts are unknown, nothing can be deleted: the dialog says so and offers only to unpublish.

Open it with `open(rows)`.

### Callbacks

- `onDone`: called with what was done.
- `onFailed`: called when some of several questions could not be deleted.
- `onClose`: called with the first of the questions once the dialog has closed, to place the focus.

### Usage

```tsx
<DeleteQuestionsDialog bind:this={dialog} onDone={handleDone} onFailed={handleFailed} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getDefaultLocale, translate } from '#lib/i18n/index.ts';
  import DeleteQuestionBody from './DeleteQuestionBody.svelte';
  import { questionTitle } from '../labels.ts';
  import { answersTogether } from '../semanticDiff.ts';
  import type { QuestionListRow } from '../listModel.ts';
  import type { DeleteQuestionsDialogProps } from './DeleteQuestionsDialog.type';

  let { onDone, onFailed, onClose }: DeleteQuestionsDialogProps = $props();

  // `t`, `commands` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands, track } = ctx;

  const uid = $props.id();
  const reasonId = `${uid}-counts-unknown`;

  let confirmDialog = $state<ConfirmDialog | undefined>();
  let countsUnknownDialog = $state<AdminDialog | undefined>();
  let rows = $state.raw<ReadonlyArray<QuestionListRow>>([]);
  let unpublishing = $state(false);
  let error = $state('');

  const single = $derived(rows.length === 1 ? rows[0].question : undefined);
  const name = $derived(single ? questionTitle(single, ctx.locale, t) : '');
  const title = $derived(
    single
      ? t('adminApp.questions.delete.questionTitle', { question: name })
      : t('adminApp.questions.bulk.deleteTitle', { count: rows.length })
  );
  const counts = $derived(answersTogether(rows.map(({ answers }) => answers)));
  const phrase = $derived(
    single
      ? single.external_id || translate(single.name, getDefaultLocale()) || t('adminApp.questions.question.untitled')
      : String(rows.length)
  );

  /**
   * Open the dialog.
   * @param questions - The questions to delete.
   */
  export async function open(questions: ReadonlyArray<QuestionListRow>): Promise<void> {
    rows = questions;
    error = '';
    await tick();
    (counts ? confirmDialog : countsUnknownDialog)?.openModal();
  }

  async function handleConfirm(): Promise<string | void> {
    const asked = rows;
    const doneText = single
      ? t('adminApp.questions.delete.questionDone', { question: name })
      : t('adminApp.questions.bulk.deleted', { count: asked.length });
    let failed = 0;
    for (const { id } of asked) if ((await commands.deleteQuestion({ id })).type !== 'success') failed++;
    const count = asked.length - failed;
    if (count) track('adminQuestions_changed', { kind: 'question', action: 'delete', count });
    if (!failed) return onDone(doneText);
    if (failed === asked.length) return t('adminApp.questions.errors.writeFailed');
    return onFailed(t('adminApp.questions.bulk.failed', { count: failed }));
  }

  async function unpublishInstead(): Promise<void> {
    if (!single || unpublishing) return;
    unpublishing = true;
    error = '';
    const doneText = t('adminApp.questions.unpublish.questionDone', { question: name });
    const result = await commands.setQuestionDraft({ id: single.id, draft: true });
    if (result.type === 'success') {
      track('adminQuestions_changed', { kind: 'question', action: 'unpublish', count: 1 });
      await onDone(doneText);
    } else error = t('adminApp.questions.errors.writeFailed');
    unpublishing = false;
    if (error) return;
    await tick();
    confirmDialog?.closeModal();
    countsUnknownDialog?.closeModal();
  }
</script>

<!-- bind: keep — confirmDialog is a $state single ref; open() opens it -->
<ConfirmDialog
  bind:this={confirmDialog}
  destructive
  {title}
  confirmLabel={t(single ? 'adminApp.questions.delete.questionConfirm' : 'adminApp.questions.bulk.deleteConfirm')}
  typeToConfirm={phrase}
  pending={unpublishing}
  {error}
  onConfirm={handleConfirm}
  onClose={() => onClose(rows[0])}
  confirmTestId="admin-questions-delete-confirm">
  {#if single}
    <DeleteQuestionBody
      {counts}
      isDraft={single.draft}
      {reasonId}
      pending={unpublishing}
      onUnpublishInstead={unpublishInstead} />
  {:else if counts}
    <p>{t('adminApp.questions.bulk.deleteAnswers', { total: counts.candidates + counts.organizations })}</p>
  {/if}
</ConfirmDialog>

<!-- bind: keep — countsUnknownDialog is a $state single ref; open() opens it while the answer counts are unknown -->
<AdminDialog
  bind:this={countsUnknownDialog}
  {title}
  pending={unpublishing}
  {error}
  onClose={() => onClose(rows[0])}
  data-testid="admin-questions-delete-counts-unknown">
  <DeleteQuestionBody
    counts={null}
    isDraft={!!single?.draft}
    {reasonId}
    showUnpublishButton={false}
    onUnpublishInstead={unpublishInstead} />
  {#snippet actions()}
    <div class="gap-sm flex w-full flex-col items-center">
      {#if single && !single.draft}
        <Button
          type="button"
          icon="hide"
          text={t('adminApp.questions.delete.unpublishInstead')}
          loading={unpublishing}
          onclick={unpublishInstead}
          data-testid="admin-questions-delete-unpublish-instead" />
      {/if}
      <Button
        type="button"
        variant="main"
        text={t('common.close')}
        onclick={() => countsUnknownDialog?.closeModal()}
        data-testid="admin-questions-delete-counts-unknown-close" />
    </div>
  {/snippet}
</AdminDialog>
