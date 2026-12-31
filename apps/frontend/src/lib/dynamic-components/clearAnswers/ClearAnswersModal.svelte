<!--@component

# Clear answers modal

A dialog that asks whether to clear the voter's answers. It says when the pinned questions are cleared with them, and offers to clear the bookmarks too when there are any.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `onClear`: Called once the answers are cleared and the dialog has closed and given the focus back, so that the caller can move it. Default: `undefined`

### Bindable functions

- `openModal`: Opens the dialog.

### Usage

```tsx
<ClearAnswersModal bind:this={modalRef} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import type { ClearAnswersModalProps } from './ClearAnswersModal.type';

  let { onClear }: ClearAnswersModalProps = $props();

  const { bookmarks, pinnedQuestions, resetVoterData, t } = getVoterContext();

  let modalRef: Modal | undefined = $state();
  let clearBookmarks = $state(false);

  export function openModal(): void {
    clearBookmarks = false;
    modalRef?.openModal();
  }

  function clear(): void {
    resetVoterData({ keepBookmarks: !clearBookmarks });
    modalRef?.closeModal();
    onClear?.();
  }
</script>

<Modal bind:this={modalRef} title={t('common.resetAnswers')} data-testid="voter-clear-answers-modal">
  <p>{t('results.clearAnswers.question')}</p>
  {#if pinnedQuestions.ids.length}
    <p data-testid="voter-clear-answers-pins-too">{t('results.clearAnswers.pinsToo')}</p>
  {/if}
  {#if bookmarks.items.length}
    <label class="gap-md py-sm min-h-touch flex cursor-pointer items-center text-start">
      <!-- bind: keep — two-way DOM checkbox bind:checked; clearBookmarks is $state(false) -->
      <input bind:checked={clearBookmarks} type="checkbox" class="checkbox" data-testid="clear-bookmarks-option" />
      <span>{t('bookmarks.clear.alsoClear', { numBookmarks: bookmarks.items.length })}</span>
    </label>
  {/if}
  {#snippet actions()}
    <div class="mx-auto flex w-full max-w-md flex-col items-center">
      <Button
        onclick={clear}
        text={t('common.resetAnswers')}
        color="warning"
        data-testid="voter-clear-answers-confirm" />
      <Button onclick={() => modalRef?.closeModal()} text={t('common.cancel')} />
    </div>
  {/snippet}
</Modal>
