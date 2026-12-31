<!--@component

# Results preview

A disclosure on the question pages showing the voter's top matches so far: one chip per match with its rank, avatar and name, and the match score when the setting asks for it. A chip opens the entity's details through `onOpenEntity`.

The preview is off unless the project enables it. Below the minimum number of answers an opened preview says how many more answers are needed. It opens by itself only when `initiallyOpen` is set and the threshold was already met when the current question appeared, so it never opens under the voter's pointer while they answer. The voter's own open or closed choice lasts for the session and wins over the setting. The matches are read only while the preview is open. `TopMatches` draws them, and animates a change in the ranking.

### Properties

- `questionId`: The id of the question on the page.
- `onOpenEntity`: Called with the match whose chip was activated.
- Any valid attributes of a `<div>` element.

### Settings

- `questions.resultsPreview`: Whether the preview is shown, for which entity type, how many matches, whether with the score, from how many answers and whether it opens by itself. When the voter has several elections, its `electionId` names the one whose matches are shown; without it, or when that election is not selected or has no nominations of the entity type, the preview shows the election whose results are in view, or else the first selected one with such nominations.
- `matching.minimumAnswers`: The lowest number of answers from which the preview lists matches.

### Tracking events

- `resultsPreview_open`: Dispatched with `trigger: 'voter'` when the voter opens the preview, and with `trigger: 'auto'` the first time in the page life it opens by itself.
- `resultsPreview_close`: Dispatched when the voter closes the preview.
- `resultsPreview_shown`: Dispatched the first time in the page life the open preview lists matches, with the number of answers then.
- `resultsPreview_entity`: Dispatched when a chip opens an entity, with the entity type and the match score, also when the score is not shown.

### Accessibility

- The toggle is a disclosure button with `aria-expanded`, controlling a region it names.
- There is no live region: a change in the ranking is not announced, and the voter reads it by moving to it.
- Each chip's accessible name holds every string shown in the chip: the rank, the name and the score.

### Usage

```tsx
<ResultsPreview questionId={question.id} onOpenEntity={(match) => (previewEntity = match)} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { topMatches } from '#lib/utils/matches.ts';
  import { markOnce } from './previewEvents';
  import TopMatches from './TopMatches.svelte';
  import type { ResultsPreviewProps } from './ResultsPreview.type';

  let { questionId, onOpenEntity, ...restProps }: ResultsPreviewProps = $props();

  // `t` and `track` are stable references; `resultsPreview`, `resultsPreviewElection`, `resultsPreviewOpen` and `locale` are reactive accessors and are read as `voterCtx.X`.
  const voterCtx = getVoterContext();
  const { t, track } = voterCtx;

  const id = $props.id();
  const toggleId = `${id}-toggle`;
  const panelId = `${id}-panel`;

  const settings = $derived(voterCtx.resultsPreview);
  const election = $derived(voterCtx.resultsPreviewElection);
  const answeredCount = $derived(
    settings && election ? voterCtx.getMatchAnswerCount(election.id, settings.entityType) : undefined
  );
  const threshold = $derived(settings?.minimumAnswers ?? 0);
  const reached = $derived(answeredCount !== undefined && answeredCount >= threshold);

  // The auto-open is decided when a question appears, not on each answer, so the strip does not open and move the answer buttons under the pointer; it opens as the next question appears.
  const reachedAtQuestionStart = $derived.by(() => {
    void questionId;
    return untrack(() => reached);
  });

  const open = $derived(voterCtx.resultsPreviewOpen ?? (!!settings?.initiallyOpen && reachedAtQuestionStart));

  /** The top matches, computed only while the preview is open and the threshold is met. */
  const top = $derived.by<Array<MaybeWrappedEntityVariant>>(() => {
    if (!open || !reached || !settings || !election) return [];
    return topMatches(
      voterCtx.getMatches(election.id, settings.entityType) ?? [],
      settings.numResults,
      voterCtx.locale
    );
  });

  $effect(() => {
    if (open && voterCtx.resultsPreviewOpen === null && markOnce('auto'))
      untrack(() => track('resultsPreview_open', { trigger: 'auto' }));
  });

  // `open` is checked before `top`, so a closed preview computes no matches for the event.
  $effect(() => {
    if (open && reached && top.length > 0 && markOnce('shown'))
      untrack(() => track('resultsPreview_shown', { answerCount: answeredCount ?? 0 }));
  });

  function toggle(): void {
    if (open) track('resultsPreview_close');
    else track('resultsPreview_open', { trigger: 'voter' });
    voterCtx.setResultsPreviewOpen(!open);
  }

  function openEntity(match: MaybeWrappedEntityVariant): void {
    const { entity, match: matchResult } = unwrapEntity(match);
    if (matchResult) track('resultsPreview_entity', { entityType: entity.type, score: matchResult.score });
    onOpenEntity(match);
  }
</script>

{#if settings && election && answeredCount !== undefined}
  <div
    {...concatClass(restProps, 'w-full')}
    data-testid="voter-questions-preview"
    style="view-transition-name: results-preview">
    <button
      type="button"
      id={toggleId}
      data-testid="voter-questions-preview-toggle"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onclick={toggle}
      class="min-h-touch px-md gap-sm text-md text-primary focus-visible:outline-base-content flex w-full items-center justify-center rounded-lg font-bold focus-visible:outline-2 focus-visible:outline-offset-2">
      <span>{t('questions.resultsPreview.title')}</span>
      <Icon name={open ? 'collapse' : 'expand'} />
    </button>
    {#if open}
      <section id={panelId} aria-labelledby={toggleId} data-testid="voter-questions-preview-panel" class="mt-xs">
        {#if !reached}
          <p data-testid="voter-questions-preview-placeholder" class="text-md text-secondary m-0 text-center">
            {t('questions.resultsPreview.answerMore', { numQuestions: Math.max(1, threshold - (answeredCount ?? 0)) })}
          </p>
        {:else if top.length === 0}
          <p data-testid="voter-questions-preview-empty" class="text-md text-secondary m-0 text-center">
            {t('questions.resultsPreview.empty')}
          </p>
        {:else}
          <TopMatches
            matches={top}
            showScore={settings.contents.includes('score')}
            onOpenEntity={openEntity}
            data-testid="voter-questions-preview-list"
            class="sm:mx-auto sm:max-w-md" />
        {/if}
      </section>
    {/if}
  </div>
{/if}
