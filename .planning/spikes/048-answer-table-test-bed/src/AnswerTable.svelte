<!-- Many questions at once, the most common scale under one sticky row of choice names. -->
<script lang="ts">
  import { tick } from 'svelte';
  import AnswerTools from './AnswerTools.svelte';
  import { bed } from './bed.svelte';
  import CategoryHeading from './CategoryHeading.svelte';
  import Chevron from './Chevron.svelte';
  import Comments from './Comments.svelte';
  import { fold, unbox } from './fold';
  import InfoRow from './InfoRow.svelte';
  import Question from './Question.svelte';
  import { commentOf, commonScale } from './questions';
  import SharedColumns from './SharedColumns.svelte';
  import { animateHeight, holdInPlace } from './smooth';
  import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';

  let {
    questions,
    entities = [],
    variant = 'compact',
    editable = true,
    pinnable = false,
    signed = false,
    info = [],
    grouped = false,
    all = questions
  }: {
    questions: Array<AnyQuestionVariant>;
    entities?: Array<AnyEntityVariant>;
    /** The default form has one question open at a time. */
    variant?: 'default' | 'compact';
    editable?: boolean;
    pinnable?: boolean;
    /** Whether the entities' comments have their pictures, and their answers a dot for them. */
    signed?: boolean;
    /** The info questions to show before the others in a comparison. */
    info?: Array<AnyQuestionVariant>;
    /** Whether the questions stand under their categories. The categories are in the order of `all`, and the questions of each in the order given, but pinned ones stand before them all. */
    grouped?: boolean;
    /** The questions the most common type is counted over, when `questions` holds only a part of them. */
    all?: Array<AnyQuestionVariant>;
  } = $props();

  const common = $derived(commonScale(all));
  const shared = $derived(bed.knobs.labels !== 'each' && common.share * 100 >= Number(bed.knobs.cutoff));
  const ordered = $derived.by(() => {
    const first = pinnable ? questions.filter((q) => bed.pins.includes(q.id)) : [];
    const rest = questions.filter((q) => !first.includes(q));
    return { first, rest: bed.knobs.order === 'common' ? rest.toSorted((a, b) => Number(common.ids.has(b.id)) - Number(common.ids.has(a.id))) : rest };
  });
  type Group = { id: string; name?: string; questions: Array<AnyQuestionVariant> };
  const groups = $derived.by((): Array<Group> => {
    const { first, rest } = ordered;
    if (!grouped || bed.knobs.categories === 'off') return [{ id: '', questions: [...first, ...rest] }];
    return [
      ...(first.length ? [{ id: '', questions: first }] : []),
      ...[...new Set(all.map((q) => q.category))].map((c) => ({ id: c.id, name: c.name, questions: rest.filter((q) => q.category === c) })).filter((g) => g.questions.length)
    ];
  });
  /** The names go with the first question in view that uses them, so they move on when its category is folded. */
  const firstShared = $derived(shared ? groups.flatMap((g) => (bed.folded[g.id] ? [] : g.questions)).find((q) => common.ids.has(q.id))?.id : undefined);
  const columns = $derived(entities.length > 0 && bed.knobs.layout === 'columns');
  /** The side-by-side scales are the voter's inputs, which the shared names stand by. */
  const scales = $derived(!entities.length || bed.knobs.layout !== 'columns');

  /** The first question's buttons come after its names, which are a row of their own. */
  const toolsBelow = $derived(variant === 'compact' && editable && bed.knobs.tools === 'below');
  let namesHeight = $state(0);
  /** The opened questions, by id. */
  const opened = $state<Record<string, boolean>>({});
  const isOpen = (id: string) => !!opened[id] || (variant === 'default' && editable && bed.knobs.start === 'always');

  let root = $state<HTMLElement>();
  const rowOf = (id: string) => root!.querySelector<HTMLElement>(`[data-question="${id}"]`);
  /** The height of a question with what stands after the shared names below it. */
  const heightOf = (row: HTMLElement) => row.offsetHeight + (row.nextElementSibling?.matches('.names') ? ((row.parentElement!.querySelector(':scope > .after') as HTMLElement | null)?.offsetHeight ?? 0) : 0);
  /** Opens a question, which closes the one open before it, and keeps it where it was on the screen. */
  async function edit(id: string) {
    const row = rowOf(id)!;
    const { top } = row.getBoundingClientRect();
    const height = heightOf(row);
    const before = Object.keys(opened).find((o) => opened[o]);
    const closing = before === undefined ? undefined : rowOf(before);
    const closingHeight = closing ? heightOf(closing) : 0;
    if (before !== undefined) opened[before] = false;
    opened[id] = true;
    await tick();
    if (closing) resize(closing, closingHeight);
    resize(row, height);
    holdInPlace(row, top);
    const body = row.querySelector<HTMLElement>('.body')!;
    (body.querySelector<HTMLElement>('input:checked') ?? body.querySelector<HTMLElement>('input, button'))?.focus({ preventScroll: true });
  }
  /** Animates a question from the height it had with what stood after its names. */
  const resize = (row: HTMLElement, from: number) => animateHeight(row, from - (heightOf(row) - row.offsetHeight));
  async function finish(id: string) {
    const row = rowOf(id)!;
    const height = heightOf(row);
    opened[id] = false;
    await tick();
    resize(row, height);
    row.querySelector<HTMLElement>('[data-edit]')?.focus({ preventScroll: true });
  }
  const foldable = $derived(bed.knobs.sections === 'fold');
  const folded = $state({ info: false, opinions: false });
</script>

{#snippet choiceNames()}
  <span class="space"></span>
  <div class="cols" style:--n={common.choices.length}>
    {#each common.choices as c (c.id)}<span>{c.label}</span>{/each}
  </div>
{/snippet}

{#snippet names()}
  <div class="names {bed.knobs.labels}" aria-hidden="true" data-sticky-names>
    {@render choiceNames()}
  </div>
{/snippet}

{#snippet heading(section: 'info' | 'opinions', title: string)}
  <h2>
    <button class="head" aria-expanded={!folded[section]} onclick={() => (folded[section] = !folded[section])}>
      {title}<Chevron />
    </button>
  </h2>
{/snippet}

{#snippet infoRows()}{#each info as question (question.id)}<InfoRow {question} {entities} you={columns} />{/each}{/snippet}

{#snippet rows()}
  {#if info.length}
    {#if foldable}{@render heading('info', 'Basic information')}{:else}<CategoryHeading id="info" name="Basic information" />{/if}
    {#if !(foldable ? folded.info : bed.folded.info)}
      {#if columns}
        <ul role="list" class="group" transition:fold onintroend={unbox}>{@render infoRows()}</ul>
      {:else}
        <!-- Its pictures stick to the top as long as it is in view -->
        <div transition:fold onintroend={unbox} data-info-section>
          <SharedColumns {entities} label="Basic information side by side"><ul role="list">{@render infoRows()}</ul></SharedColumns>
        </div>
      {/if}
    {/if}
    {#if foldable}{@render heading('opinions', 'Opinions')}{/if}
  {/if}
  {#if !(info.length && foldable && folded.opinions)}
  {#each groups as group (group.id)}
  {#if group.name}<CategoryHeading id={group.id} name={group.name} />{/if}
  {#if !bed.folded[group.id]}
  <ul role="list" class="group" transition:fold onintroend={unbox}>
    {#each group.questions as question (question.id)}
      {@const below = question.id === firstShared && scales && bed.knobs.labels === 'top'}
      {@const after = below && (toolsBelow || (!isOpen(question.id) && bed.knobs.comments !== 'off' && entities.some((e) => commentOf(e, question))))}
      <Question
        {question}
        {entities}
        {variant}
        names={!(shared && common.ids.has(question.id))}
        {signed}
        {after}
        foldable={shared && !common.ids.has(question.id)}
        {editable}
        {pinnable}
        bind:open={() => isOpen(question.id), (v) => (opened[question.id] = v)}
        onEdit={() => edit(question.id)}
        onDone={() => finish(question.id)} />
      {#if below}
        <!-- Stands below the first question that uses it, and sticks to the top once scrolled there -->
        <li class="names top" class:close={!isOpen(question.id)} class:unlined={after} bind:offsetHeight={namesHeight} aria-hidden="true" data-sticky-names>{@render choiceNames()}</li>
        {#if after}
          <li class="after"><span class="space"></span>{#if toolsBelow}<div class="tools-below"><AnswerTools {question} large /></div>{:else}<div class="comments-after"><Comments {question} {entities} {signed} /></div>{/if}</li>
          <!-- The line of the names, which stands below the buttons until it sticks under the names -->
          <li class="line" style:--h="{namesHeight}px" aria-hidden="true"></li>
        {/if}
      {/if}
    {/each}
  </ul>
  {/if}
  {/each}
  {/if}
{/snippet}

<div class="answers" bind:this={root}>
  {#if columns}
    <SharedColumns {entities} label="Answers side by side" you>{@render rows()}</SharedColumns>
  {:else}
    {@render rows()}
    {#if shared && scales && bed.knobs.labels === 'bottom'}{@render names()}{/if}
  {/if}
</div>

<style>
  .answers { container-type: inline-size; }
  ul { list-style: none; margin: 0; padding: 0; }
  h2 { font-size: 18px; margin: 0; padding: 20px 12px 8px; }
  h2 > button.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; font-weight: 700; text-align: start; cursor: pointer; }
  .group { display: contents; }
  .names { position: sticky; top: var(--table-top, 0px); z-index: 3; background: var(--color-base-100); padding: 8px 12px; border-bottom: 1px solid var(--color-base-300); }
  .names.bottom:not(:first-child) { top: auto; bottom: 0; border-bottom: 0; border-top: 1px solid var(--color-base-300); }
  /* Drawn over the line above the next question, which it replaces */
  .names.top { margin-bottom: -1px; }
  /* Takes up the empty foot of the question above, so that the names stand as near its dots as in the app */
  .names.close { margin-top: -14px; padding-top: 4px; }
  .names.unlined { border-bottom: 0; margin-bottom: 0; }
  .after { padding: 0 12px 4px; }
  .line { position: sticky; top: calc(var(--table-top, 0px) + var(--h)); z-index: 3; height: 1px; margin-bottom: -1px; background: var(--color-base-300); }
  .comments-after { padding-bottom: 14px; }
  .space { display: none; }
  .cols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); align-items: end; }
  .cols > span { text-align: center; font-size: 11px; line-height: 1.2; color: var(--color-secondary); padding-inline: 2px; overflow-wrap: anywhere; }
  @container (min-width: 700px) {
    .names, .after { display: grid; grid-template-columns: 2fr 3fr; gap: 16px; }
    .space { display: block; }
    .cols > span { font-size: 13px; }
  }
</style>
