<!--@component

# Category dialogs

Ask whether to publish, unpublish or delete a question category, and do it.

- Before a publish or unpublish the dialog says how many questions it shows or hides, and how many of them stay drafts.
- A refusal is shown inside the dialog, which stays open. That a category to delete is in use closes it and is left to the caller to say.

Open one with `open(id, kind)`.

### Properties

- `questionsByCategory`: every question of each category by the category's id.
- `categoryName`: the name of the category with the id.
- `refusalOf`: the text of a refusal to publish or unpublish.

### Callbacks

- `onDone`: called with what was done.
- `onInUse`: called when the category could not be deleted because it has questions.
- `onClose`: called with the category's id once a dialog has closed, to place the focus.

### Usage

```tsx
<CategoryDialogs bind:this={dialogs} {questionsByCategory} {categoryName} {refusalOf} onDone={reportDone} onInUse={reportInUse} onClose={focusCategory} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { refusalReason } from '#lib/admin/utils/actionRefusal.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CategoryDialogKind, CategoryDialogsProps } from './CategoryDialogs.type';

  let { questionsByCategory, categoryName, refusalOf, onDone, onInUse, onClose }: CategoryDialogsProps = $props();

  // `t`, `commands` and `track` are stable references.
  const { t, commands, track } = getAdminContext();

  /** The category asked about, as it was when its dialog was opened: its name, and how many of its questions are published and are drafts. */
  let askedCategory = $state.raw<{ id: string; name: string; count: number; drafts: number } | null>(null);
  /** What the visibility dialog asks: the message namespace and test id part of its texts. */
  let visibility = $state<'publish' | 'unpublish'>('publish');
  let visibilityDialog = $state<ConfirmDialog | undefined>();
  let deleteDialog = $state<ConfirmDialog | undefined>();

  /**
   * Open a dialog.
   * @param id - The category.
   * @param kind - What to ask about it.
   */
  export async function open(id: string, kind: CategoryDialogKind): Promise<void> {
    const questions = questionsByCategory.get(id) ?? [];
    const count = questions.filter((question) => !question.draft).length;
    askedCategory = { id, name: categoryName(id), count, drafts: questions.length - count };
    if (kind !== 'delete') visibility = kind;
    await tick();
    (kind === 'delete' ? deleteDialog : visibilityDialog)?.openModal();
  }

  async function confirmCategory(): Promise<string | void> {
    if (!askedCategory) return;
    const { id, name } = askedCategory;
    const action = visibility;
    const result = await commands.setQuestionCategoryDraft({ id, draft: action === 'unpublish' });
    if (result.type !== 'success') return refusalOf(result, name);
    track('adminQuestions_changed', { kind: 'category', action, count: 1 });
    await onDone(
      action === 'publish'
        ? t('adminApp.questions.publish.categoryDone', { category: name, count: result.data.count })
        : t('adminApp.questions.unpublish.categoryDone', { category: name })
    );
  }

  async function confirmCategoryDelete(): Promise<string | void> {
    if (!askedCategory) return;
    const { id, name } = askedCategory;
    const result = await commands.deleteQuestionCategory({ id });
    if (refusalReason(result) === 'inUse') return onInUse(id);
    if (result.type !== 'success') return t('adminApp.questions.errors.writeFailed');
    track('adminQuestions_changed', { kind: 'category', action: 'delete', count: 1 });
    await onDone(t('adminApp.questions.delete.categoryDone', { category: name }));
  }

  function handleClose(): void {
    if (askedCategory) onClose(askedCategory.id);
  }
</script>

<!-- bind: keep — visibilityDialog is a $state single ref; open() opens it -->
<ConfirmDialog
  bind:this={visibilityDialog}
  title={t(`adminApp.questions.${visibility}.categoryTitle`, { category: askedCategory?.name ?? '' })}
  confirmLabel={t(`adminApp.questions.${visibility}.categoryConfirm`)}
  onConfirm={confirmCategory}
  onClose={handleClose}
  confirmTestId="admin-questions-{visibility}-category-confirm">
  <p>{t(`adminApp.questions.${visibility}.categoryBody`, { count: askedCategory?.count ?? 0 })}</p>
  {#if visibility === 'publish' && askedCategory?.drafts}
    <p>{t('adminApp.questions.publish.categoryDraftsStay', { drafts: askedCategory.drafts })}</p>
  {/if}
</ConfirmDialog>

<!-- bind: keep — deleteDialog is a $state single ref; open() opens it -->
<ConfirmDialog
  bind:this={deleteDialog}
  destructive
  title={t('adminApp.questions.delete.categoryTitle', { category: askedCategory?.name ?? '' })}
  confirmLabel={t('adminApp.questions.delete.categoryConfirm')}
  onConfirm={confirmCategoryDelete}
  onClose={handleClose}
  confirmTestId="admin-questions-delete-category-confirm">
  <p>{t('adminApp.questions.delete.categoryBody')}</p>
</ConfirmDialog>
