<!--
@component Entities of one type and election side by side: how well they match the user, their basic information in columns, and their answers to the opinion questions together with the user's own.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext`.

### Properties

- `entities`: The entities to compare. One alone is compared with the user.
- `questions`: The opinion questions, in the order to show them.
- `infoQuestions`: The info questions whose answers to show. Default: `[]`
- `order`: The order the questions are given in. Default: `'category'`
- `orders`: The orders the user can choose from in the heading of the opinions. Default: `[]`
- `answers`, `questionWeights`, `pinnedQuestions`, `editable`: As in `OpinionQuestionList`.
- Any valid attributes of a `<div>` element
- The CSS variable `--table-pad`: The room at the sides of the content, inside lines and backgrounds as wide as the component. Default: `0.75rem`

### Callbacks

- `onOrder`: Called with the order the user chooses.
- `onOpenEntity`: Called with an entity when the user presses its marker.

### Settings

- `entityDetails.contents`: Whether the basic information and the opinions are shown, by the type of the entities. Both are when the setting has neither for the type.
- `questions.showCategoryTags`: Whether the questions stand under the names of their categories, or have the tags of theirs when the order goes across them.

### Accessibility

- The markers are no Tab stops, which would be one for each entity in every question. Place `ComparisonPicker` or other buttons that open the same entities beside this component.

### Usage

```tsx
<EntityComparison {entities} {questions} {infoQuestions} answers={voterCtx.answers} editable />
```
-->

<script lang="ts">
  import { fade } from 'svelte/transition';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Menu } from '#lib/components/menu/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { OpinionQuestionList } from '#lib/dynamic-components/opinionQuestions/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { entityContents } from '#lib/utils/entityDetails.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { QUESTION_ORDER } from '#lib/utils/questions/index.ts';
  import { fold, unfolded } from '#lib/utils/smoothHeight.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import EntityInfoTable from './EntityInfoTable.svelte';
  import type { Snippet } from 'svelte';
  import type { EntityComparisonProps } from './EntityComparison.type';

  let {
    entities,
    questions,
    infoQuestions = [],
    order = QUESTION_ORDER.Category,
    orders = [],
    answers,
    questionWeights,
    pinnedQuestions,
    editable = false,
    onOrder,
    onOpenEntity,
    ...restProps
  }: EntityComparisonProps = $props();

  const ctx = getAppContext();
  const { t } = ctx;

  type Section = 'info' | 'opinions' | 'scores';
  const folded = $state<Record<Section, boolean>>({ scores: false, info: false, opinions: false });

  const hasScores = $derived(entities.some((item) => unwrapEntity(item).match));

  const contents = $derived(
    entities.length
      ? entityContents({
          appSettings: ctx.appSettings,
          entityType: unwrapEntity(entities[0]).entity.type,
          excludeTabs: ['children']
        })
      : []
  );

  const orderLabel = $derived(t('bookmarks.compare.order.label'));
  /** An order that goes across the categories leaves no place for their headings. */
  const categories = $derived.by(() => {
    if (!ctx.appSettings.questions.showCategoryTags) return 'none';
    return order === QUESTION_ORDER.Category ? 'headings' : 'tags';
  });
  const shortOrder = $derived(t(`bookmarks.compare.order.short.${order}`));

  ////////////////////////////////////////////////////////////////////
  // Markers
  ////////////////////////////////////////////////////////////////////

  /** The marker at the pointer. Those of a question lie under the button that opens it for editing. */
  function markerAt({ clientX, clientY, target }: MouseEvent): HTMLElement | undefined {
    if (!onOpenEntity || !(target instanceof Element) || target.closest('[data-open]')) return undefined;
    const direct = target.closest<HTMLElement>('[data-marker]');
    if (direct) return direct;
    // Only through the button of the marker's own question: anything else on top keeps its presses.
    const question = target.closest('[data-edit]')?.closest('[data-question]');
    if (!question) return undefined;
    const markers = document
      .elementsFromPoint(clientX, clientY)
      .map((element) => element.closest<HTMLElement>('[data-marker]'));
    return markers.find((marker) => marker !== null && question.contains(marker)) ?? undefined;
  }

  function openMarked(event: MouseEvent): void {
    // A press of the keyboard has no place.
    const id = event.detail > 0 ? markerAt(event)?.dataset.marker : undefined;
    const item = id && entities.find((candidate) => unwrapEntity(candidate).entity.id === id);
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    onOpenEntity?.(item);
  }

  let hovered: HTMLElement | undefined;
  function hover(event: PointerEvent): void {
    const marker = event.type === 'pointerleave' ? undefined : markerAt(event);
    if (marker === hovered) return;
    hovered?.removeAttribute('data-hovered');
    hovered = marker;
    hovered?.setAttribute('data-hovered', '');
  }
</script>

{#snippet section(id: Section, title: string, content: Snippet)}
  <!-- A line parts the headings of folded sections. -->
  <div
    class="bg-primary text-primary-content relative flex min-h-48 items-center gap-12 px-(--table-pad,0.75rem) py-8 not-first:mt-px">
    <h2 class="text-lg font-bold">
      <!-- Its press area is the whole row, under the choice of an order. -->
      <button
        type="button"
        class="cursor-pointer text-start outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current"
        aria-expanded={!folded[id]}
        data-testid="entity-comparison-{id}"
        onclick={() => (folded[id] = !folded[id])}>{title}</button>
    </h2>
    {#if id === 'opinions' && !folded.opinions && questions.length > 1 && orders.length > 1}
      <div transition:fade={{ duration: prefersReducedMotion() ? 0 : DELAY.xs }}>
        <Menu
          label={orderLabel}
          items={orders.map((option) => ({ id: option, text: t(`bookmarks.compare.order.${option}`) }))}
          selected={order}
          onSelect={(item) => onOrder?.(item.id)}>
          {#snippet trigger(attributes)}
            <!-- As tall to the finger as any button -->
            <button
              type="button"
              class="small-label bg-base-300 outline-primary-content relative flex h-[1.75rem] cursor-pointer items-center gap-4 rounded-full ps-12 pe-8 whitespace-nowrap outline-offset-2 before:absolute before:inset-x-0 before:-inset-y-8 focus-visible:outline-2"
              aria-label={t('common.labelAndValue', { label: orderLabel, value: shortOrder })}
              title={orderLabel}
              data-testid="entity-comparison-order"
              {...attributes}>{shortOrder}<Icon name="expand" size="sm" /></button>
          {/snippet}
        </Menu>
      </div>
    {/if}
    <span
      class={['ms-auto transition-transform duration-200 motion-reduce:transition-none', !folded[id] && 'rotate-180']}
      ><Icon name="expand" /></span>
  </div>
  {#if !folded[id]}
    <!-- Without a box, so that what sticks to the top does so for as long as the page scrolls -->
    <div class="contents" transition:fold onintroend={unfolded}>{@render content()}</div>
  {/if}
{/snippet}

{#snippet scores()}<EntityInfoTable {entities} content="scores" />{/snippet}

{#snippet info()}<EntityInfoTable {entities} questions={infoQuestions} />{/snippet}

{#snippet opinions()}
  {#if questions.length}
    <OpinionQuestionList {questions} {entities} {answers} {questionWeights} {pinnedQuestions} {editable} {categories} />
  {:else}
    <p class="text-secondary my-16 text-center">{t('questions.answers.noAnswer')}</p>
  {/if}
{/snippet}

<!-- svelte-warning: accepted — pressing a marker is a pointer shortcut; the cards of ComparisonPicker open the same entities by keyboard. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  {...concatClass(restProps, ['text-neutral', onOpenEntity && 'opens-markers'].filter(Boolean).join(' '))}
  onclickcapture={openMarked}
  onpointermove={hover}
  onpointerleave={hover}>
  {#if hasScores}{@render section('scores', t('bookmarks.compare.score'), scores)}{/if}
  {#if contents.includes('info')}{@render section('info', t('bookmarks.compare.basicInfo'), info)}{/if}
  {#if contents.includes('opinions')}{@render section('opinions', t('entityDetails.tabs.opinions'), opinions)}{/if}
</div>

<style>
  .opens-markers :global([data-marker]) {
    cursor: pointer;
  }
  .opens-markers :global([data-hovered]) {
    outline: 2px solid var(--color-base-content);
    outline-offset: 1px;
  }
  /* A press here opens the marked entity, so the tip of the question's edit button does not show. */
  .opens-markers :global([data-answer]:has([data-hovered]) .tooltip::before),
  .opens-markers :global([data-answer]:has([data-hovered]) .tooltip::after) {
    display: none;
  }
</style>
