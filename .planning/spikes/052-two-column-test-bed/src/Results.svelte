<!-- The results: what is opened stands beside the list. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { SvelteSet } from 'svelte/reactivity';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import Modal from '#lib/components/modal/Modal.svelte';
  import AnswerEditor from '#lib/dynamic-components/answerEditor/AnswerEditor.svelte';
  import { answerEditorDrawer } from '#lib/dynamic-components/answerEditor/openAnswerEditor.svelte.ts';
  import EntityCard from '#lib/dynamic-components/entityCard/EntityCard.svelte';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/openEntityDrawer.svelte.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { currentMatch } from '#lib/utils/matches.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { answers, bed } from './bed.svelte';
  import Beside from './Beside.svelte';
  import { column } from './column.svelte';
  import Filters from './Filters.svelte';

  const left = new SvelteSet<string>();
  const listed = $derived(bed.matches.filter((m) => !left.has(partyOf(m))));

  let opened = $state<string>();
  const openedEntity = $derived(opened && bed.matches.find((m) => idOf(m) === opened));
  const isEditing = $derived(drawerHost.levels.some(({ key }) => key.startsWith('answers')));
  const isFiltering = $derived(drawerHost.levels.some(({ key }) => key === 'filters'));

  function idOf(m: unknown): string {
    return unwrapEntity(m as never).nomination!.id;
  }
  function partyOf(m: unknown): string {
    return unwrapEntity(m as never).nomination!.parentNomination!.entity.name;
  }

  openEntityDrawer(
    () => openedEntity && currentMatch({ e: { candidate: bed.matches } } as never, openedEntity as never),
    () => (opened = undefined)
  );
  const openAnswers = answerEditorDrawer(() => 'Your answers');

  function toggle(id: string): void {
    opened = opened === id && column.hasRoom ? undefined : id;
  }
  function edit(): void {
    if (isEditing) return drawerHost.close();
    opened = undefined;
    openAnswers({ electionId: 'e', entityType: 'candidate' });
  }

  function filter(): void {
    if (isFiltering) return drawerHost.close();
    opened = undefined;
    drawerHost.open({ key: 'filters', title: () => 'Filter the candidates', component: Filters, props: () => ({ left }) });
  }

  let clearing = $state<Modal>();
  function clear(): void {
    answers.reset();
    clearing?.closeModal();
  }

  $effect(() => {
    if (bed.knobs.empty === 'first' && column.hasRoom) untrack(() => (opened ??= idOf(bed.matches[0])));
  });
  $effect(() => () => drawerHost.close('filters'));

  ////////////////////////////////////////////////////////////////////
  // Holding the open card still while the others move
  ////////////////////////////////////////////////////////////////////

  let list = $state<HTMLElement>();
  let top: number | undefined;
  const current = () => list?.querySelector('[aria-current="true"]')?.getBoundingClientRect().top;
  $effect.pre(() => {
    void listed;
    top = untrack(() => bed.knobs.resort) === 'hold' ? current() : undefined;
  });
  $effect(() => {
    void listed;
    const now = current();
    if (top !== undefined && now !== undefined)
      (list!.closest('.areas') ? list!.closest('main')! : window).scrollBy({ top: now - top, behavior: 'instant' });
  });
</script>

{#snippet answersInColumn()}
  <div class="card"><AnswerEditor electionId="e" entityType="candidate" shape={{}} onShape={() => {}} onClose={() => {}} /></div>
{/snippet}

<section class="results" data-mark={openedEntity && column.hasPopup ? bed.knobs.mark : undefined}>
  <h1 tabindex="-1">Your best matches</h1>
  <p>Candidates in Westport, compared with your {bed.answeredCount} answers.</p>
  <div class="tools">
    {#if !(bed.knobs.empty === 'answers' && column.hasRoom)}
      <button aria-pressed={column.hasRoom ? isEditing : undefined} onclick={edit}>Edit your answers</button>
    {/if}
    <button aria-pressed={column.hasRoom ? isFiltering : undefined} onclick={filter}>Filter{left.size ? ` (${left.size})` : ''}</button>
    <button onclick={() => clearing?.openModal()}>Clear answers</button>
    <span role="status">{listed.length} candidates</span>
  </div>

  <ul bind:this={list} role="list">
    {#each listed as match (idOf(match))}
      {@const id = idOf(match)}
      <li animate:flip={{ duration: prefersReducedMotion() ? 0 : 450 }} aria-current={id === opened && column.hasRoom ? 'true' : undefined} data-id={id}>
        <EntityCard entity={match as never} action={() => toggle(id)} headerOnly={column.isOpen && bed.knobs.cards === 'names'} />
      </li>
    {/each}
  </ul>
</section>

{#if bed.knobs.empty === 'answers'}
  <Beside title="Your answers" side="start" narrow="hidden">{@render answersInColumn()}</Beside>
{:else if bed.knobs.empty === 'hint'}
  <Beside title="Hint" narrow="hidden">
    <p class="hint">Open a candidate to see their answers here. The list stays beside them.</p>
  </Beside>
{/if}

<!-- Asks for a decision before anything else, so it stays modal. -->
<Modal bind:this={clearing} title="Clear your answers?">
  <p>The results are then in no order. “Start over” in the options brings them back.</p>
  {#snippet actions()}
    <button class="btn btn-primary" onclick={clear}>Clear</button>
    <button class="btn btn-ghost" onclick={() => clearing?.closeModal()}>Cancel</button>
  {/snippet}
</Modal>

<style>
  .results { padding: 16px 0 32px; }
  h1, p { text-align: center; }
  p { padding: 4px 16px 0; color: var(--color-secondary); }
  .tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; padding: 16px 12px; }
  .tools button { min-height: 44px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--color-secondary); font-size: 14px; cursor: pointer; }
  .tools button[aria-pressed='true'] { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-primary-content); }
  .tools span { font-size: 14px; color: var(--color-secondary); }
  ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 0; margin: 0; list-style: none; overflow-anchor: none; }
  li { position: relative; border-radius: 6px; transition: opacity 200ms; }
  .results[data-mark='outline'] li[aria-current] { outline: 3px solid var(--color-primary); outline-offset: -1px; z-index: 1; }
  .results[data-mark='bar'] li[aria-current]::after { content: ''; position: absolute; inset: 0 0 0 auto; width: 6px; background: var(--color-primary); border-radius: 0 6px 6px 0; }
  .results[data-mark='fade'] li:not([aria-current], :hover, :focus-within) { opacity: 0.75; }
  .card { background: var(--color-base-100); border: 1px solid var(--color-base-300); border-radius: 16px; min-height: 100%; }
  .hint { margin-top: 120px; padding: 32px; border: 2px dashed var(--color-secondary); border-radius: 16px; color: var(--color-base-content); }
</style>
