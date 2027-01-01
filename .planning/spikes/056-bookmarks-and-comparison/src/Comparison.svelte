<!-- The entities of one type and election with the voter's answers: who is compared, the basic information and the opinions. -->
<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { fade } from 'svelte/transition';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { EntityTag } from '#lib/components/entityTag/index.ts';
  import { entityAnswerer } from '#lib/components/questions/index.ts';
  import { EntityCard } from '#lib/dynamic-components/entityCard/index.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { fold, unfolded } from '#lib/utils/smoothHeight.ts';
  import { bed } from './bed.svelte';
  import InfoTable from './InfoTable.svelte';
  import Marker from './Marker.svelte';
  import { orderAll } from './order';
  import QuestionList from './QuestionList.svelte';
  import SortButton from './SortButton.svelte';
  import type { Snippet } from 'svelte';
  import type { SvelteSet } from 'svelte/reactivity';
  import type { Order } from './order';

  let {
    width,
    items,
    electionId,
    leftOut,
    onOpen,
    onClose,
    onAdd
  }: { /** Of the content, in rem. The headings and lines are as wide as the page. */ width: number; items: Array<MaybeWrappedEntityVariant>; electionId: string; leftOut: SvelteSet<string>; onOpen: (item: MaybeWrappedEntityVariant) => void; onClose: () => void; /** Leave out when there is no one left to add. */ onAdd?: () => void } = $props();

  const ctx = getVoterContext();
  const { answers, pinnedQuestions, questionWeights, t } = ctx;

  const idOf = (item: MaybeWrappedEntityVariant) => unwrapEntity(item).nomination!.id;
  const compared = $derived(items.filter((item) => !leftOut.has(idOf(item))));
  const isVertical = $derived(bed.knobs.card === 'vertical');
  const hasScores = $derived(compared.some((item) => unwrapEntity(item).match));
  const box = $derived(bed.knobs.box);

  /** Makes the list as wide as its widest row: a list that wraps would otherwise take all the room there is. */
  function fitRows(list: HTMLElement): () => void {
    // Observed anew for others, on the same list, so that the focus can return to the button in it
    void `${isVertical} ${items.map(idOf)} ${!!onAdd}`;
    const fit = () => {
      list.style.width = '';
      const rects = [...list.children].map((child) => child.getBoundingClientRect());
      if (rects.length) list.style.width = `${Math.ceil(Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left)))}px`;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(list.closest('section')!.parentElement!);
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }
  const typeName = $derived(t(`common.${unwrapEntity(items[0]).entity.type}.${compared.length === 1 ? 'singular' : 'plural'}` as never));

  /** The look of a card, which stands on a tinted box. */
  function lookOf(isIn: boolean): 'primary' | 'tinted' | 'white' {
    if (bed.knobs.chosen === 'white') return isIn ? 'white' : 'tinted';
    if (!isIn) return 'white';
    return bed.knobs.chosen === 'primary' ? 'primary' : 'tinted';
  }

  // The markers lie under the button that opens a question for editing, so the pointer's place tells which one is meant. They are no buttons of their own, which would add hundreds of Tab stops: from the keyboard the cards above open the same details.
  function markerAt({ clientX, clientY, target }: MouseEvent): HTMLElement | undefined {
    if (!(target instanceof Element) || target.closest('[data-open]')) return undefined;
    const direct = target.closest<HTMLElement>('[data-marker]');
    if (direct) return direct;
    // Only through the button of the marker's own question: anything else on top, such as the menu, keeps its presses
    const question = target.closest('[data-edit]')?.closest('[data-question]');
    if (!question) return undefined;
    return document.elementsFromPoint(clientX, clientY).map((e) => e.closest<HTMLElement>('[data-marker]')).find((e) => question.contains(e) && e) ?? undefined;
  }
  function openMarked(event: MouseEvent): void {
    // A press of the keyboard has no place
    const marker = event.detail > 0 ? markerAt(event) : undefined;
    const item = marker && items.find((candidate) => unwrapEntity(candidate).entity.id === marker.dataset.marker);
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    onOpen(item);
  }
  let hovered: HTMLElement | undefined;
  function hover(event: PointerEvent): void {
    const marker = event.type === 'pointerleave' ? undefined : markerAt(event);
    if (marker === hovered) return;
    hovered?.removeAttribute('data-hovered');
    hovered = marker;
    hovered?.setAttribute('data-hovered', '');
  }

  const infoQuestions = $derived(
    [...new Set(compared.flatMap((item) => unwrapEntity(item).nomination?.applicableQuestions ?? []))].filter(
      (question) => question.category.isInfo && !getCustomData(question).hidden
    )
  );

  let picked = $state<Order>('app');
  /** One alone differs from no one. */
  const orders = $derived(
    (
      [
        ['app', 'By category'],
        ['differ', t('bookmarks.compare.order.differ')],
        ['distance', t('bookmarks.compare.order.distance')],
        ['weight', t('bookmarks.compare.order.weight')]
      ] as Array<[Order, string]>
    ).filter(([id]) => id !== 'differ' || compared.length > 1)
  );
  const order = $derived(orders.some(([id]) => id === picked) ? picked : 'app');

  const comparedIds = $derived(compared.map(idOf).toSorted().join());
  /** As today: not ordered anew while the voter edits, so that no question moves away from under the finger. */
  const questions = $derived.by(() => {
    void comparedIds;
    const by = order;
    return untrack(() => {
      const entities = compared.map((item) => unwrapEntity(item).entity);
      const answered = ctx.getOpinionQuestions(electionId).filter((question) => entities.some((entity) => question.isAnswered(entity.answers[question.id])));
      return by === 'app' ? answered : orderAll(answered, by, entities as never, answers as never, questionWeights.getWeight);
    });
  });

  const folded = $state({ score: false, info: false, opinions: false });
</script>

{#snippet section(id: 'score' | 'info' | 'opinions', title: string, content: Snippet)}
  <!-- A line parts the headings of folded sections -->
  <div class="bg-primary text-primary-content relative flex min-h-48 items-center gap-12 px-(--pad) py-8 not-first:mt-px" data-testid="heading-{id}">
    <h2 class="text-lg font-bold">
      <!-- Its press area is the whole row, under the pill -->
      <button
        type="button"
        class="cursor-pointer text-start outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current"
        aria-expanded={!folded[id]}
        data-testid="section-{id}"
        onclick={() => (folded[id] = !folded[id])}>{title}</button>
    </h2>
    {#if id === 'opinions' && !folded.opinions && questions.length > 1}
      <div transition:fade={{ duration: prefersReducedMotion() ? 0 : 150 }}><SortButton options={orders} value={order} onPick={(next) => (picked = next)} /></div>
    {/if}
    <span class={['ms-auto transition-transform duration-200 motion-reduce:transition-none', !folded[id] && 'rotate-180']}><Icon name="expand" /></span>
  </div>
  {#if !folded[id]}
    <div class="contents" transition:fold onintroend={unfolded}>{@render content()}</div>
  {/if}
{/snippet}

{#snippet score()}<InfoTable entities={compared} scores />{/snippet}
{#snippet info()}<InfoTable entities={compared} questions={infoQuestions} />{/snippet}
{#snippet opinions()}
  <QuestionList {questions} entities={compared} {answers} {questionWeights} {pinnedQuestions} editable showCategories={ctx.appSettings.questions.showCategoryTags} flat={order !== 'app'} />
{/snippet}

<section
  aria-labelledby="comparing"
  class={['relative mx-auto mb-lg w-fit rounded-lg', box === 'tinted' ? 'bg-base-300 px-12 pb-12' : box === 'outline' ? 'border-base-300 -mt-px border px-12 pb-12' : '']}
  class:on-page={box !== 'tinted'}
  style:min-width="min(100% - 1.25rem, 36rem)"
  style:max-width="min(100% - 1.25rem, {width - 1.5}rem)"
  data-testid="comparing">
  <!-- As tall as the button that opened the comparison, whose place it takes. A press on it closes too, as the close button does for the keyboard. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <h2 id="comparing" onclick={onClose} class="min-h-touch flex cursor-pointer items-center justify-center gap-6 px-32 text-md font-bold">
    <Icon name="compare" />Comparing {compared.length} {typeName}
  </h2>
  <Button variant="icon" icon="close" text="Close the comparison" class="absolute! end-0 top-0" data-testid="close-comparison" onclick={onClose} />
  <ul {@attach fitRows} role="list" aria-label={t('bookmarks.compare.who')} class={['mx-auto my-0 flex max-w-full list-none gap-6 p-0', isVertical ? 'flex-wrap justify-center' : 'flex-col @min-[40rem]:flex-row @min-[40rem]:flex-wrap @min-[40rem]:justify-center']}>
    {#each items as item (idOf(item))}
      {@const id = idOf(item)}
      {@const isIn = !leftOut.has(id)}
      {@const look = lookOf(isIn)}
      <li
        class={['contestant relative flex min-w-0 items-center rounded-md border', isVertical ? 'w-[6.75rem] flex-col' : 'max-w-full ps-4', look]}
        data-testid="compared-card">
        {#if isVertical}
          {@const { entity, nomination } = unwrapEntity(item)}
          <button type="button" class="flex w-full grow cursor-pointer flex-col items-center gap-4 px-4 pt-8 text-center text-sm" data-testid="entity-card-action" onclick={() => onOpen(item)}>
            <Marker answerer={entityAnswerer(item)} />
            <span class="card-text w-full font-bold wrap-break-word hyphens-auto">{entity.name}</span>
            {#if nomination?.parentNomination}
              <span class="card-text"><EntityTag entity={nomination.parentNomination} variant="short" hideParent class="text-xs" /></span>
            {/if}
          </button>
        {:else}
          <div class="grid min-w-0 grow py-4">
            <EntityCard entity={item} variant="subcard" headerOnly showMarker action={() => onOpen(item)} class="wrap-break-word" />
          </div>
        {/if}
        <label class={['z-1 flex shrink-0 cursor-pointer items-center justify-center', isVertical ? 'h-touch w-full' : 'w-touch self-stretch']}>
          <input
            type="checkbox"
            class={['checkbox checkbox-sm', look === 'primary' ? 'border-primary-content! text-primary-content!' : 'checkbox-primary']}
            checked={isIn}
            aria-label={t('bookmarks.compare.include', { name: unwrapEntity(item).entity.name })}
            onchange={() => leftOut.delete(id) || leftOut.add(id)} />
        </label>
      </li>
    {/each}
    {#if onAdd}
      <li class={['add relative flex rounded-md', bed.knobs.add === 'dashed' && 'border-secondary border border-dashed', isVertical ? 'min-h-[7rem] w-[6.75rem]' : 'min-h-touch']}>
        <button
          type="button"
          class={['text-primary focus-visible:outline-base-content flex w-full cursor-pointer items-center justify-center gap-4 rounded-md px-8 text-center font-bold outline-offset-1 focus-visible:outline-2', isVertical && 'flex-col']}
          aria-haspopup="dialog"
          data-testid="add-more"
          onclick={onAdd}><Icon name="add" />Add more</button>
      </li>
    {/if}
  </ul>
  {#if !compared.length}
    <p class="mt-8 mb-0 text-center" role="status">Choose at least one to compare with your answers.</p>
  {/if}
</section>

{#if compared.length}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="answers text-neutral pb-lg" style:--pad="max(0.75rem, calc(50cqi - {width / 2 - 0.75}rem))" data-testid="comparison" onclickcapture={openMarked} onpointermove={hover} onpointerleave={hover}>
    {#if hasScores}{@render section('score', 'Score', score)}{/if}
    {@render section('info', t('bookmarks.compare.basicInfo'), info)}
    {@render section('opinions', t('entityDetails.tabs.opinions'), opinions)}
  </div>
{/if}

<style>
  .contestant { --card: var(--color-base-100); background-color: var(--card); border-color: var(--color-base-100); transition: background-color 150ms; }
  /* White on white needs a line */
  .on-page .contestant { border-color: var(--color-base-300); }
  .add { transition: background-color 150ms; }
  @media (hover: hover) {
    .add:hover { background-color: var(--color-base-100); }
  }
  .on-page .add:hover { background-color: var(--color-base-300); }
  .tinted { --card: var(--color-base-300); }
  .contestant.primary { --card: var(--color-primary); border-color: var(--color-primary); }
  /* The whole card is the button's, and shades as one */
  .contestant :global([data-testid='entity-card-action']) { background: none !important; box-shadow: none !important; outline: none; }
  .contestant :global([data-testid='entity-card-action']::after) { content: ''; position: absolute; inset: 0; border-radius: inherit; }
  .contestant:has(:global([data-testid='entity-card-action']:focus-visible)) { outline: 2px solid var(--color-base-content); outline-offset: 1px; }
  @media (hover: hover) {
    .contestant:hover { background-color: color-mix(in oklab, var(--card), var(--color-base-content) 12%); }
  }
  /* The circle of the initials is tinted by default, which a tinted card hides */
  .tinted :global(figure.bg-base-300) { background-color: var(--color-base-100); }
  .primary :global(article *:not([data-marker], [data-marker] *, figure, figure *)) { color: var(--color-primary-content); }
  .primary .card-text, .primary .card-text :global(*) { color: var(--color-primary-content); }
  .primary .card-text :global(svg) { fill: currentColor; }
  .primary :global([data-marker]) { box-shadow: 0 0 0 2px var(--color-primary-content); }
  .primary :global(figure.bg-base-300) { color: var(--color-base-content); }
  /* The rows are as wide as the page, so that their lines and backgrounds are, and their content is not */
  .answers :global([data-testid='opinion-question'] > *), .answers :global(h3 > button) { padding-inline: var(--pad); }
  .answers :global([data-marker]) { cursor: pointer; }
  .answers :global([data-hovered]) { outline: 2px solid var(--color-base-content); outline-offset: 1px; }
  /* A press here opens the marked one, not the question */
  .answers :global([data-answer]:has([data-hovered]) .tooltip::before),
  .answers :global([data-answer]:has([data-hovered]) .tooltip::after) { display: none; }
  @media (prefers-reduced-motion: reduce) { .contestant { transition: none; } }
</style>
