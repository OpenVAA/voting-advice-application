<!--@component

# Shared choices dialog

Asks whether an edit of a question's choices goes to every question that has the same ones, or to the one question only. Says how many of the others have answers, and lists them.

- `open()`: open the dialog.

### Properties

- `peers`: the other questions with the same choices.
- `onChoose`: called with the answer once the dialog has closed; not called on Cancel.
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { questionTitle } from '#lib/admin/questions/labels.ts';
  import { hasOrMayHaveAnswers } from '#lib/admin/questions/semanticDiff.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { ChoiceSharing, SharedChoicesDialogProps } from './SharedChoicesDialog.type';

  let { peers, onChoose }: SharedChoicesDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  let dialog = $state<AdminDialog | undefined>();
  let chosen: ChoiceSharing | undefined;

  const answered = $derived(
    peers.filter(({ answers }) => answers && hasOrMayHaveAnswers(answers.candidates + answers.organizations)).length
  );

  /** Open the dialog. */
  export function open(): void {
    chosen = undefined;
    dialog?.openModal();
  }

  function choose(sharing: ChoiceSharing): void {
    chosen = sharing;
    dialog?.closeModal();
  }
</script>

<!-- bind: keep — dialog is a $state single ref; open() opens it -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.questions.editor.choices.shared.title')}
  onClose={() => {
    if (chosen) onChoose(chosen);
  }}
  data-testid="admin-question-editor-shared">
  <p>
    {t('adminApp.questions.editor.choices.shared.count', { count: peers.length })}
    {#if answered > 0}{t('adminApp.questions.editor.choices.shared.answered', { count: answered })}{/if}
  </p>
  <details>
    <summary class="cursor-pointer">{t('adminApp.questions.editor.choices.shared.show')}</summary>
    <ul class="ps-lg gap-xs mt-sm flex list-disc flex-col">
      {#each peers as peer (peer.id)}
        <li>{questionTitle(peer, ctx.locale, t)}</li>
      {/each}
    </ul>
  </details>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      <Button
        type="button"
        variant="main"
        text={t('adminApp.questions.editor.choices.shared.changeAll', { count: peers.length + 1 })}
        onclick={() => choose('all')}
        data-testid="admin-question-editor-shared-all" />
      <Button
        type="button"
        text={t('adminApp.questions.editor.choices.shared.changeThis')}
        onclick={() => choose('this')}
        data-testid="admin-question-editor-shared-this" />
      <Button type="button" color="secondary" text={t('common.cancel')} onclick={() => dialog?.closeModal()} />
    </div>
  {/snippet}
</AdminDialog>
