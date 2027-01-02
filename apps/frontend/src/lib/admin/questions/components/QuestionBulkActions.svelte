<!--@component

# Question bulk actions

The actions on the selected questions of the Admin App's list: Publish, Unpublish, Move to a category and Delete.

- Publish is disabled, with its reason, when every selected question is published already, and Unpublish when every one is a draft.
- Delete is disabled, with its reason, while the answer counts are unknown.

### Properties

- `selection`: the selected questions.

### Callbacks

- `onSetDraft`: publish the questions, or make them drafts again. The bar is busy until it settles.
- `onMove`, `onDelete`: called with the questions.

### Usage

```tsx
<QuestionBulkActions {selection} onSetDraft={setDraft} onMove={askMove} onDelete={askDelete} />
```
-->

<script lang="ts">
  import { SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { QuestionBulkActionsProps } from './QuestionBulkActions.type';

  let { selection, onSetDraft, onMove, onDelete }: QuestionBulkActionsProps = $props();

  const { t } = getAppContext();

  const TEST_ID = 'admin-questions-bulk';

  /** Which of the two writes is under way. */
  let writing = $state<'publish' | 'unpublish'>();

  const rows = $derived(selection.rows);
  const anyDraft = $derived(rows.some(({ question }) => question.draft));
  const anyPublished = $derived(rows.some(({ question }) => !question.draft));
  const count = $derived(t('adminApp.questions.bulk.selected', { count: rows.length }));

  async function setDraft(draft: boolean): Promise<void> {
    if (writing) return;
    writing = draft ? 'unpublish' : 'publish';
    try {
      await onSetDraft(rows, draft);
    } finally {
      writing = undefined;
    }
  }
</script>

<SelectionBar label={t('adminApp.questions.bulk.label')} {count} onClear={() => selection.clear()} testId={TEST_ID}>
  <Button
    type="button"
    icon="show"
    text={t('adminApp.questions.publish.question')}
    loading={writing === 'publish'}
    disabled={!!writing || !anyDraft}
    disabledReason={!writing && !anyDraft ? t('adminApp.questions.bulk.allPublished') : undefined}
    onclick={() => setDraft(false)}
    data-testid="{TEST_ID}-publish" />
  <Button
    type="button"
    icon="hide"
    text={t('adminApp.questions.unpublish.question')}
    loading={writing === 'unpublish'}
    disabled={!!writing || !anyPublished}
    disabledReason={!writing && !anyPublished ? t('adminApp.questions.bulk.allDrafts') : undefined}
    onclick={() => setDraft(true)}
    data-testid="{TEST_ID}-unpublish" />
  <Button
    type="button"
    icon="move"
    text={t('adminApp.questions.actions.move')}
    disabled={!!writing}
    onclick={() => onMove(rows)}
    data-testid="{TEST_ID}-move" />
  <Button
    type="button"
    icon="trash"
    color="warning"
    text={t('adminApp.questions.actions.delete')}
    disabled={!!writing || rows.some(({ answers }) => !answers)}
    disabledReason={rows.some(({ answers }) => !answers) ? t('adminApp.questions.list.countsFailed') : undefined}
    onclick={() => onDelete(rows)}
    data-testid="{TEST_ID}-delete" />
</SelectionBar>
