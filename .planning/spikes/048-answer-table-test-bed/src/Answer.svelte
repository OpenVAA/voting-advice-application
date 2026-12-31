<!--
The answers to one question in every view: the voter's own input or answer and, in a comparison, the candidates' answers with it.
The inputs are the app's own. For the build these are props of the app's `OpinionQuestionInput`.
-->
<script lang="ts">
  import { OpinionQuestionInput } from '#lib/components/questions/index.ts';
  import { isNumberQuestion, isPreferenceOrderQuestion } from '@openvaa/data';
  import { bed } from './bed.svelte';
  import Cells from './Cells.svelte';
  import CommentDot from './CommentDot.svelte';
  import Marker from './Marker.svelte';
  import MiniScale from './MiniScale.svelte';
  import RankingColumns from './RankingColumns.svelte';
  import { answerText, commentOf, displayOf, picked, rowChoices, valueOf } from './questions';
  import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';

  type Compared = { entity: AnyEntityVariant; answer: unknown };
  let {
    question,
    mode = 'answer',
    answer,
    compare = [],
    variant = 'default',
    header = true,
    names = true,
    dots = false,
    onShadedBg = false,
    valid = $bindable(true),
    onChange
  }: {
    question: AnyQuestionVariant;
    /** Whether the voter can answer here, or the answers are only shown. */
    mode?: 'answer' | 'display';
    /** The voter's answer. */
    answer?: unknown;
    /** The answers to show with the voter's, each with whose it is. */
    compare?: Array<Compared>;
    /** The compact form has smaller texts and dots, and no names of the choices unless `names` asks for them. */
    variant?: 'default' | 'compact';
    /** Whether columns have their own row of pictures. */
    header?: boolean;
    /** Whether the choices of a side-by-side scale are named. */
    names?: boolean;
    /** Whether the answers that have a comment are marked. */
    dots?: boolean;
    onShadedBg?: boolean;
    valid?: boolean;
    onChange?: (details: { value: unknown }) => void;
  } = $props();

  const compact = $derived(variant === 'compact');
  const display = $derived(compare.length ? displayOf(question, bed.knobs.layout) : undefined);
  const columns = $derived(display === 'columns');
  const row = $derived(rowChoices(question));
  const choices = $derived(row ?? ('choices' in question ? (question.choices as Array<{ id: string; label: string }>) : []));
  const ordinal = $derived(question.type === 'singleChoiceOrdinal');
  const yours = $derived(picked(question, answer));
  const open = $derived(mode === 'answer');
  const entities = $derived(compare.map((c) => c.entity));
  const said = $derived(new Map(compare.map((c) => [c.entity.id, c.answer])));
  const commented = (e: AnyEntityVariant) => dots && !!commentOf(e, question);
  const at = (id: string) => entities.filter((e) => picked(question, said.get(e.id)).includes(id));
  const missing = $derived(entities.filter((e) => valueOf(question, said.get(e.id)) === undefined));
  const ranking = (a: unknown) => picked(question, a).map((id) => choices.find((c) => c.id === id)!);
  /** Whether a choice picked by a candidate, or the number they gave, is the voter's as well. */
  const same = (a: unknown, id?: string) => (id === undefined ? valueOf(question, a) === valueOf(question, answer) : yours.includes(id));
  /** The place of an answer among the choices of an ordinal question. */
  function step(a: unknown) {
    const i = choices.findIndex((c) => c.id === picked(question, a)[0]);
    return !ordinal || i < 0 ? undefined : i;
  }

  /** The voter's number, which follows the thumb while it is dragged. */
  let number = $derived(isNumberQuestion(question) ? (valueOf(question, answer) as number | undefined) : undefined);
  const follow = ({ target }: Event) => display === 'number' && (number = (target as HTMLInputElement).valueAsNumber);
  const numbers = $derived(
    display === 'number'
      ? [{ entity: undefined, value: number }, ...compare.map((c) => ({ entity: c.entity, value: valueOf(question, c.answer) as number | undefined }))]
          .filter((n) => n.value !== undefined)
          .toSorted((a, b) => a.value! - b.value!)
      : []
  );
  const share = (value: number) => (value - (question as never as { min: number }).min) / ((question as never as { max: number }).max - (question as never as { min: number }).min);
  const place = (value: number) => `calc(16px + (100% - 32px) * ${share(value)})`;
  /** The candidates by number, each on the line or as many places below it as it takes not to cover another. */
  const onNumber = $derived.by(() => {
    const out: Array<{ entity: AnyEntityVariant; value: number; level: number }> = [];
    for (const { entity, value } of numbers) {
      if (!entity) continue;
      let level = 0;
      while (out.some((o) => o.level === level && Math.abs(share(o.value) - share(value!)) < 0.1)) level++;
      out.push({ entity, value: value!, level });
    }
    return out;
  });
  /** The candidates stand on the scale's line, one below another, and below the voter's dot where they agree. */
  const onLine = $derived(display === 'scale' && bed.knobs.marks === 'below');
</script>

{#snippet cellText(a: unknown, entity?: AnyEntityVariant)}
  {@const own = !entity}
  {@const place = step(a)}
  {#if valueOf(question, a) === undefined}
    <span class="faint">–{#if !own}<span class="sr-only">No answer</span>{/if}</span>
  {:else}
    <span class="said-here" title={answerText(question, a)}>
      {#if place !== undefined}<MiniScale steps={choices.length} at={place} you={own ? undefined : step(answer)} {own} large={!compact} color={entity && bed.color(entity.id)} />{/if}
      {#if place !== undefined && !names}
        <span class="sr-only">{answerText(question, a)}</span>
      {:else if isNumberQuestion(question)}
        <span class:same={!own && same(a)}>{answerText(question, a)}</span>
      {:else}
        <span>{#each picked(question, a) as id, i (id)}{i ? ', ' : ''}<span class:same={!own && same(a, id)}>{choices.find((c) => c.id === id)?.label}</span>{/each}</span>
      {/if}
    </span>
  {/if}
{/snippet}

{#snippet input()}
  <OpinionQuestionInput {question} {mode} {onShadedBg} answer={(mode === 'display' && display === 'number' ? undefined : answer) as never} rankingStartOver={false} bind:valid onChange={onChange as never} />
{/snippet}

{#snippet marks()}
  <div class="cols marks" class:on-line={onLine} style:--n={choices.length}>
    {#each choices as c (c.id)}
      <span class="group-marks" class:below-yours={yours.includes(c.id)}>
        {#each at(c.id) as e (e.id)}<span title="{e.name}: {c.label}"><Marker entity={e} commented={commented(e)} /><span class="sr-only">{e.name}: {c.label}</span></span>{/each}
      </span>
    {/each}
  </div>
{/snippet}

<div class="answers-here {variant}" class:shaded={onShadedBg} data-display={display} data-mode={mode}>
  {#if columns && isPreferenceOrderQuestion(question)}
    <RankingColumns bare={!header} {onShadedBg} names={!compact} caption={question.text} {commented} columns={[{ ranked: ranking(answer) }, ...compare.map((c) => ({ entity: c.entity, ranked: ranking(c.answer) }))]} />
  {:else if columns}
    <div class="columns" class:named={names && ordinal}>
      <Cells label="Answers side by side" {entities} {header} {commented} names={!compact}>
        {#snippet you()}
          <span class="cell you"><span class="sr-only">You: </span>{@render cellText(answer)}</span>
        {/snippet}
        {#snippet cell(e)}{@render cellText(said.get(e.id), e)}{#if commented(e) && !header}<CommentDot />{/if}{/snippet}
      </Cells>
    </div>
  {:else if display === 'scale' && !onLine}{@render marks()}{/if}

  {#if !columns || open}
    {#key `${bed.resets}-${bed.cleared[question.id] ?? 0}`}
      <!-- The events come from the input inside -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class={['voters', display]}
        class:under={columns}
        class:dots={(compact || display) && bed.knobs.dots !== 'circles'}
        class:dark={bed.knobs.dots === 'dark'}
        class:row-scale={compact && row}
        class:no-names={row && ((compact && !names) || onLine)}
        class:wide={compact && !row && !display}
        class:ordinal
        style:--levels={Math.max(0, ...onNumber.map((n) => n.level))}
        oninput={follow}>
        {@render input()}
        {#if onLine}{@render marks()}
        {:else if display === 'list'}
          {#each choices as c, i (c.id)}
            <span class="toward" class:beside-yours={yours.includes(c.id)} style:grid-row={i + 1}>
              {#each at(c.id) as e (e.id)}<span title="{e.name}: {c.label}"><Marker entity={e} commented={commented(e)} /><span class="sr-only">{e.name}: {c.label}</span></span>{/each}
            </span>
          {/each}
        {:else if display === 'number'}
          <div class="on-number" aria-hidden="true">
            {#each onNumber as n (n.entity.id)}<span style:left={place(n.value)} style:top="{n.level * 33}px" title="{n.entity.name}: {n.value}"><Marker entity={n.entity} commented={commented(n.entity)} /></span>{/each}
            {#if number !== undefined}<i style:left={place(number)}></i>{/if}
          </div>
        {/if}
      </div>
    {/key}
  {/if}

  {#if onLine && names}
    <div class="cols shown-names" style:--n={choices.length} aria-hidden="true">{#each choices as c (c.id)}<span>{c.label}</span>{/each}</div>
  {/if}
  {#if display === 'number' && numbers.length}
    <ul class="numbers" role="list">
      {#each numbers as n (n.entity?.id ?? 'you')}
        <li class:same={n.value === number}>{#if n.entity}<Marker entity={n.entity} /><span class="sr-only">{n.entity.name}: </span>{:else}<b data-you>You</b>{/if} {n.value}</li>
      {/each}
    </ul>
  {/if}
  {#if compact && display && !columns && missing.length}
    <div class="missing faint">No answer {#each missing as e (e.id)}<span><Marker entity={e} size={24} /><span class="sr-only">{e.name}</span></span>{/each}</div>
  {/if}
</div>

<style>
  .answers-here { min-width: 0; --dot: var(--color-base-300); }
  .shaded { --dot: var(--color-base-100); }
  .cols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .group-marks { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; padding-inline: 2px; }
  .marks { padding-bottom: 4px; align-items: end; }
  .scale { display: grid; }
  .scale > :global(*) { grid-area: 1 / 1; min-width: 0; }
  /* The middle of the first candidate is at the middle of the dots, and the presses go to the dots */
  .on-line { align-items: start; padding-top: 1px; pointer-events: none; z-index: 1; }
  .row-scale > .on-line { padding-top: 7px; }
  .on-line .group-marks { flex-direction: column; flex-wrap: nowrap; align-items: center; justify-content: flex-start; }
  .on-line .below-yours { padding-top: 35px; }
  .shown-names { padding-top: 2px; }
  .shown-names > span { text-align: center; font-size: 11px; line-height: 1.2; color: var(--color-secondary); padding-inline: 2px; overflow-wrap: anywhere; }
  .default .shown-names > span { font-size: 13px; }

  /* The inputs in the middle, their names to the right and the candidates from the inputs to the left, in shared rows */
  .list { position: relative; display: grid; grid-template-columns: minmax(0, 2fr) 32px minmax(0, 3fr); row-gap: 12px; }
  .list.ordinal { grid-auto-rows: 1fr; }
  .list > :global([data-testid='opinion-question-input']), .list :global(fieldset) { display: contents; }
  .list :global(fieldset label) { grid-column: 2 / 4; min-width: 0; }
  .list :global(fieldset label:nth-of-type(1)) { grid-row: 1; }
  .list :global(fieldset label:nth-of-type(2)) { grid-row: 2; }
  .list :global(fieldset label:nth-of-type(3)) { grid-row: 3; }
  .list :global(fieldset label:nth-of-type(4)) { grid-row: 4; }
  .list :global(fieldset label:nth-of-type(5)) { grid-row: 5; }
  .list :global(fieldset label:nth-of-type(6)) { grid-row: 6; }
  .list :global(fieldset label:nth-of-type(7)) { grid-row: 7; }
  .list :global(fieldset label:nth-of-type(8)) { grid-row: 8; }
  .list :global(fieldset + p) { grid-column: 1 / -1; }
  .compact .list :global(fieldset label) { font-size: 14px; line-height: 1.3; }
  .toward { grid-column: 1 / 3; display: flex; flex-direction: row-reverse; align-items: center; gap: 3px; padding-inline-end: 1px; min-width: 0; pointer-events: none; z-index: 1; }
  /* They overlap when there is no room for them all */
  .toward > span { flex: 0 1 30px; min-width: 0; display: flex; justify-content: flex-end; }
  .toward.beside-yours { padding-inline-end: 35px; }

  .number { position: relative; padding-bottom: calc(var(--levels) * 33px); }
  .on-number { position: absolute; inset: auto 0 calc(22px + var(--levels) * 33px); pointer-events: none; }
  [data-mode='display'] .number { margin-top: -20px; }
  [data-mode='display'] .on-number { inset: 36px 0 auto; }
  .on-number > * { position: absolute; translate: -50% -50%; }
  .on-number > span { display: flex; border-radius: 99px; outline: 2px solid var(--around); }
  .on-number > i { width: 32px; height: 32px; border-radius: 99px; border: 2px solid var(--color-primary); background: var(--color-primary); box-shadow: inset 0 0 0 4px var(--around); outline: 2px solid var(--around); }
  .answers-here { --around: var(--color-base-100); }
  .shaded { --around: var(--color-base-300); }
  .numbers { list-style: none; margin: 0; padding: 4px 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 16px; }
  .numbers > li { display: flex; align-items: center; gap: 6px; font-size: 14px; }

  .missing { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 4px; font-size: 14px; padding-block: 4px; }
  .faint { color: var(--color-secondary); }
  .wide { padding-block: 10px; }
  .same { color: var(--color-primary); font-weight: 700; }

  .columns { padding-block: 4px; }
  .columns.named .faint { align-self: center; }
  .columns.named :global(.cell) { align-items: flex-start; padding-top: 4px; }
  .said-here { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 100%; }
  .cell.you { width: 100%; height: 100%; background: var(--color-base-200); border-radius: 8px; color: var(--color-primary); font-weight: 700; padding: 4px; }
  .shaded .cell.you { background: var(--color-base-100); --dot: var(--color-base-300); }
  .default :global(.cell) { font-size: 14px; }
  .default .under { margin-top: 20px; }
</style>
