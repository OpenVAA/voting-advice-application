<!--@component

# Saved answers popup

A dialog that tells a returning voter that their earlier answers are in use and for which constituency they were given, and leads to the results or the questions or clears the answers. Closing it leaves the voter where they are, with the answers in use. To be used with `popupQueue`.

The results are offered only with at least `matching.minimumAnswers` answers. Both links carry the saved elections and constituencies, so that the voter is not asked for them again, unless the address already names some.

### Dynamic component

Reads the voter context from its property.

### Properties

- `voterContext`: The voter context, passed as a property because the popup queue renders its popups outside the Voter App.
- `onClear`: Called, once the dialog has closed, when the voter chooses to clear the answers.
- Any valid properties of a `<Modal>` component.

### Settings

- `matching.minimumAnswers`: Affects whether the results are offered.

### Tracking events

- `returningVoter_chosen`: with the choice, when the voter follows a link or clears the answers

### Usage

```tsx
popupQueue.push({ component: SavedAnswersPopup, props: { voterContext, onClear } });
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { beforeNavigate } from '$app/navigation';
  import type { EventAttributes } from '#lib/analytics/events.schema.ts';
  import type { SavedAnswersPopupProps } from './SavedAnswersPopup.type';

  let { voterContext, onClear, ...restProps }: SavedAnswersPopupProps = $props();

  const voterCtx = $derived(voterContext);
  const { answers, getRoute, t, track } = $derived(voterContext);

  // Answers of any elections, because the voter may not have chosen theirs on this visit.
  const numAnswers = $derived(Object.keys(answers.answers).length);

  const selection = $derived(
    voterCtx.selectedElections.length && voterCtx.selectedConstituencies.length ? undefined : voterCtx.savedSelection
  );
  const constituencies = $derived(selection?.constituencies ?? voterCtx.selectedConstituencies);
  /** Takes up the saved selection for this visit, when none is chosen yet. */
  function resumeSelection(): void {
    if (!selection) return;
    voterCtx.chooseSelection({
      electionId: selection.elections.map((e) => e.id),
      constituencyId: selection.constituencies.map((c) => c.id)
    });
  }

  let modalRef: Modal | undefined = $state();

  onMount(() => modalRef?.openModal());

  // Before the page changes, so that no view transition runs under the open dialog.
  beforeNavigate(() => modalRef?.closeModal());

  function trackChoice(choice: EventAttributes<'returningVoter_chosen'>['choice']): void {
    track('returningVoter_chosen', { choice });
  }

  function clear(): void {
    trackChoice('clear');
    modalRef?.closeModal();
    onClear();
  }
</script>

<Modal
  bind:this={modalRef}
  title={t('questions.savedAnswers.title')}
  icon="checkCircle"
  data-testid="saved-answers"
  {...restProps}>
  <div class="gap-sm grid text-center">
    <p class="my-0">{t('questions.savedAnswers.content', { numAnswers })}</p>
    {#if constituencies.length}
      <p class="my-0" data-testid="saved-answers-constituency">
        {t('questions.savedAnswers.constituencies', {
          numConstituencies: constituencies.length,
          names: constituencies.map((c) => c.name).join(t('common.multipleAnswerSeparator'))
        })}
      </p>
    {/if}
  </div>
  {#snippet actions()}
    <div class="mx-auto flex w-full max-w-md flex-col items-center">
      {#if numAnswers >= voterCtx.appSettings.matching.minimumAnswers}
        <Button
          href={getRoute.current('Results')}
          onclick={() => {
            resumeSelection();
            trackChoice('results');
          }}
          variant="main"
          icon="results"
          text={t('questions.savedAnswers.results')}
          data-testid="saved-answers-results" />
      {/if}
      <Button
        href={getRoute.current('Questions')}
        onclick={() => {
          resumeSelection();
          trackChoice('questions');
        }}
        icon="opinion"
        text={t('questions.savedAnswers.questions')}
        data-testid="saved-answers-questions" />
      <Button
        onclick={clear}
        icon="close"
        color="warning"
        text={t('common.resetAnswers')}
        data-testid="saved-answers-clear" />
    </div>
  {/snippet}
</Modal>
