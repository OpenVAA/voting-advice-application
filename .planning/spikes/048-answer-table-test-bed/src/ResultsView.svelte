<!-- The results with the answers beside them on a wide screen and in a panel over them on a phone. -->
<script lang="ts">
  import { flip } from 'svelte/animate';
  import EntityCard from '#lib/dynamic-components/entityCard/EntityCard.svelte';
  import ResultsPreview from '#lib/dynamic-components/resultsPreview/ResultsPreview.svelte';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import AnswerTable from './AnswerTable.svelte';
  import { bed } from './bed.svelte';
  import Strip from './Strip.svelte';

  let { onOpen }: { onOpen: (id: string) => void } = $props();

  let shape = $state<'closed' | 'one' | 'full'>('closed');
  let onlyOpen = $state(false);
  /** Taken when the filter is turned on, so that a question does not vanish once answered. */
  let kept = $state<Array<string>>([]);
  let index = $state(0);
  let offset = $state(0);
  let dragging = $state(false);
  let startY = 0;
  let moved = false;
  let panel = $state<HTMLElement>();
  let opener = $state<HTMLButtonElement>();

  const wide = matchMedia('(min-width: 1000px)');
  let isWide = $state(wide.matches);
  $effect(() => {
    const update = () => (isWide = wide.matches);
    wide.addEventListener('change', update);
    return () => wide.removeEventListener('change', update);
  });

  const list = $derived(onlyOpen ? bed.questions.filter((q) => kept.includes(q.id)) : bed.questions);
  const one = $derived(shape === 'one' && !isWide && bed.knobs.drag === 'on');
  const current = $derived(bed.questions[Math.min(index, bed.questions.length - 1)]);
  const canDrag = $derived(bed.knobs.drag === 'on');

  function filterOpen() {
    onlyOpen = !onlyOpen;
    kept = bed.questions.filter((q) => !bed.answers[q.id]).map((q) => q.id);
  }
  function open() {
    shape = 'full';
    requestAnimationFrame(() => panel?.querySelector<HTMLElement>('h2')?.focus());
  }
  function close() {
    shape = 'closed';
    requestAnimationFrame(() => opener?.focus());
  }
  /** The first question that shows in the table, which the panel keeps when it is made small. */
  function firstShown() {
    const top = panel!.querySelector('.panel-scroll')!.getBoundingClientRect().top + 40;
    const row = [...panel!.querySelectorAll<HTMLElement>('[data-question]')].find((r) => r.getBoundingClientRect().bottom > top + 40);
    return Math.max(0, bed.questions.findIndex((q) => q.id === row?.dataset.question));
  }
  function shrink() {
    index = firstShown();
    shape = 'one';
  }
  function grow() {
    const { id, category } = current;
    bed.folded[category.id] = false;
    shape = 'full';
    requestAnimationFrame(() => panel?.querySelector(`[data-question="${id}"]`)?.scrollIntoView({ block: 'center' }));
  }
  function down(e: PointerEvent) {
    dragging = true;
    moved = false;
    startY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!dragging) return;
    offset = e.clientY - startY;
    if (Math.abs(offset) > 6) moved = true;
  }
  function up() {
    if (!dragging) return;
    dragging = false;
    if (offset > 70) one ? close() : shrink();
    else if (offset < -50 && one) grow();
    offset = 0;
  }
</script>

{#snippet head()}
  <div class="bar">
    <h2 tabindex="-1">Your answers <small>{bed.answeredCount} of {bed.questions.length}</small></h2>
    {#if !one}<button class="chip" aria-pressed={onlyOpen} onclick={filterOpen}>Unanswered</button>{/if}
    {#if !isWide}<button class="done" onclick={close}>Done</button>{/if}
  </div>
{/snippet}

<div class="results">
  <section class="list" aria-label="Results">
    <h1>Candidates</h1>
    {#if bed.answeredCount < 5}<p class="hint">Answer {5 - bed.answeredCount} more to rank the candidates.</p>{/if}
    <ol role="list">
      {#each bed.matches as match (unwrapEntity(match as never).entity.id)}
        {@const { entity } = unwrapEntity(match as never)}
        <li animate:flip={{ duration: prefersReducedMotion() ? 0 : 450 }}>
          <EntityCard entity={match as never} action={() => onOpen(entity.id)} />
          <button class="save" aria-pressed={bed.saved.includes(entity.id)} aria-label="Save {entity.name}" onclick={() => bed.toggle('saved', entity.id)}>
            <svg viewBox="0 0 24 24" width="22" aria-hidden="true"><path d="M6 3h12v18l-6-5-6 5z" fill={bed.saved.includes(entity.id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>
          </button>
        </li>
      {/each}
    </ol>
  </section>

  {#if isWide}
    <section class="side" aria-label="Your answers">
      {@render head()}
      <div class="panel-scroll"><AnswerTable questions={list} all={bed.questions} grouped pinnable /></div>
    </section>
  {:else if shape === 'closed'}
    <button class="opener" bind:this={opener} onclick={open}>Edit your answers</button>
  {:else}
    <section
      class="sheet"
      class:one
      class:dragging
      style:transform="translateY({one ? Math.max(offset, -40) : Math.max(offset, 0)}px)"
      bind:this={panel}
      aria-label="Your answers"
      onkeydown={(e) => e.key === 'Escape' && close()}
      role="dialog"
      tabindex="-1">
      {#if canDrag}
        <button
          class="grip"
          aria-label={one ? 'Show all questions' : 'Show one question'}
          onpointerdown={down}
          onpointermove={move}
          onpointerup={up}
          onpointercancel={up}
          onclick={() => !moved && (one ? grow() : shrink())}><i></i></button>
      {/if}
      {#if !one && bed.knobs.strip === 'row'}<Strip {onOpen} />{/if}
      {#if !one && bed.knobs.strip === 'list'}
        <div class="preview"><ResultsPreview questionId="table" onOpenEntity={(m) => onOpen(unwrapEntity(m).entity.id)} /></div>
      {/if}
      {@render head()}
      <div class="panel-scroll">
        {#if one}
          {#key current.id}<AnswerTable questions={[current]} all={bed.questions} />{/key}
          <div class="steps">
            <button class="chip" disabled={index === 0} onclick={() => index--}>Previous</button>
            <span>{index + 1} / {bed.questions.length}</span>
            <button class="chip" disabled={index >= bed.questions.length - 1} onclick={() => index++}>Next</button>
          </div>
        {:else if list.length}
          <AnswerTable questions={list} all={bed.questions} grouped pinnable />
        {:else}
          <p class="hint">You have answered every question.</p>
        {/if}
      </div>
    </section>
  {/if}
</div>

<style>
  .results { max-width: 640px; margin: 0 auto; padding: 0 12px 110px; }
  h1 { font-size: 24px; margin: 16px 0; text-align: start; }
  .hint { padding: 16px; text-align: center; color: var(--color-secondary); margin: 0; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
  li { position: relative; min-width: 0; }
  .save { position: absolute; right: 4px; bottom: 4px; width: 44px; height: 44px; display: grid; place-items: center; color: var(--color-primary); z-index: 1; cursor: pointer; }
  .bar { display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-top: 1px solid var(--color-base-300); }
  h2 { flex: 1; font-size: 16px; margin: 0; text-align: start; outline: none; min-width: 0; }
  h2 small { font-weight: 400; color: var(--color-secondary); font-size: 13px; white-space: nowrap; }
  .chip { min-height: 44px; padding: 0 12px; border-radius: 99px; border: 1px solid var(--color-base-300); font-size: 14px; cursor: pointer; }
  .chip[aria-pressed='true'] { background: var(--color-primary); color: var(--color-primary-content); }
  .chip:disabled { opacity: 0.4; }
  .done { min-height: 44px; padding: 0 8px; font-weight: 700; color: var(--color-primary); cursor: pointer; }
  .opener { position: fixed; left: 50%; translate: -50% 0; bottom: 16px; z-index: 10; min-height: 48px; padding: 0 24px; border-radius: 99px; background: var(--color-primary); color: var(--color-primary-content); font-weight: 700; box-shadow: 0 3px 14px #0005; cursor: pointer; white-space: nowrap; }
  .sheet { position: fixed; inset: auto 0 0; z-index: 20; height: calc(100dvh - 56px); display: flex; flex-direction: column; background: var(--color-base-100); border-radius: 16px 16px 0 0; box-shadow: 0 -4px 24px #0004; transition: transform 0.2s; }
  .sheet.one { height: auto; max-height: 60dvh; }
  .sheet.dragging { transition: none; }
  .sheet .panel-scroll { flex: 1; min-height: 0; padding-bottom: 72px; }
  .sheet.one .panel-scroll { padding-bottom: 12px; flex: 0 1 auto; }
  .grip { height: 28px; display: grid; place-items: center; touch-action: none; cursor: grab; flex: none; }
  .grip i { width: 44px; height: 5px; border-radius: 9px; background: var(--color-secondary); opacity: 0.5; }
  .preview { padding: 4px 12px; max-height: 42dvh; overflow-y: auto; flex: none; }
  .steps { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; font-size: 14px; }
  @media (min-width: 1000px) {
    .results { max-width: 1160px; display: grid; grid-template-columns: minmax(0, 1fr) 460px; gap: 28px; padding-bottom: 24px; }
    .side { position: sticky; top: 72px; align-self: start; height: calc(100dvh - 88px); margin-top: 16px; display: flex; flex-direction: column; border: 1px solid var(--color-base-300); border-radius: 12px; overflow: hidden; }
    .side .bar { border: 0; }
    .side .panel-scroll { flex: 1; min-height: 0; }
  }
</style>
