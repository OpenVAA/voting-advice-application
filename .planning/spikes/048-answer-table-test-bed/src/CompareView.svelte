<!-- The saved candidates side by side, in the same table as the quick edit. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import AnswerTable from './AnswerTable.svelte';
  import { bed } from './bed.svelte';
  import { infoQuestions, nominations } from './data';
  import Marker from './Marker.svelte';
  import { candidateAnswer, distance } from './questions';
  import type { AnyQuestionVariant } from '@openvaa/data';

  let { onOpen }: { onOpen: (id: string) => void } = $props();
  let sort = $state('differ');
  let choosing = $state(false);

  const entities = $derived(bed.saved.map((id) => nominations.find((n) => n.entity.id === id)!.entity));
  const scores = $derived(Object.fromEntries(bed.matches.map((m) => unwrapEntity(m as never)).map(({ entity, match }) => [entity.id, match?.score])));

  const mean = (xs: Array<number | undefined>) => {
    const known = xs.filter((x) => x !== undefined);
    return known.length ? known.reduce((a, b) => a + b, 0) / known.length : -1;
  };
  function key(q: AnyQuestionVariant): number {
    const theirs = entities.map((e) => candidateAnswer(e, q));
    if (sort === 'differ') return mean(theirs.flatMap((a, i) => theirs.slice(i + 1).map((b) => distance(q, a, b))));
    if (sort === 'you') return mean(theirs.map((a) => distance(q, a, bed.answers[q.id])));
    if (sort === 'important') return bed.answers[q.id] ? bed.weight(q.id) : 0;
    return 0;
  }
  /** Set by the order chosen, not by each answer, so that no row moves under the finger. */
  let order = $state.raw<Array<string>>([]);
  $effect(() => {
    void [sort, bed.saved.length, bed.knobs.set];
    order = sortNow();
  });
  const sortNow = () => untrack(() => bed.questions.map((q) => ({ id: q.id, k: key(q) })).toSorted((a, b) => b.k - a.k).map((x) => x.id));
  const shown = $derived(order.map((id) => bed.questions.find((q) => q.id === id)).filter((q) => q !== undefined));
</script>

<div class="page">
  <h1>Compare saved</h1>
  <ul class="people" role="list">
    {#each entities as e (e.id)}
      <li>
        <button class="person" onclick={() => onOpen(e.id)}><Marker entity={e} size={40} /><span>{e.name}</span>{#if scores[e.id] !== undefined}<b>{scores[e.id]}%</b>{/if}</button>
        <button class="remove" aria-label="Remove {e.name}" onclick={() => bed.toggle('saved', e.id)}>×</button>
      </li>
    {/each}
    <li><button class="add" aria-expanded={choosing} onclick={() => (choosing = !choosing)}>{choosing ? 'Close' : '+ Add'}</button></li>
  </ul>
  {#if choosing}
    <div class="choose">
      {#each nominations.filter((n) => !bed.saved.includes(n.entity.id)) as n (n.id)}
        <button onclick={() => bed.toggle('saved', n.entity.id)}><Marker entity={n.entity} />{n.entity.name}</button>
      {/each}
    </div>
  {/if}

  <label class="sort">Order
    <select bind:value={sort}>
      <option value="differ">Where they differ most</option>
      <option value="you">Furthest from your answers</option>
      <option value="important">Most important to you</option>
      <option value="app">As in the app</option>
    </select>
  </label>

  {#if bed.knobs.sections === 'check'}
    <label class="info"><input type="checkbox" bind:checked={bed.info} /> Show basic information</label>
  {/if}

  {#if entities.length}
    <div class="frame">
      <AnswerTable questions={shown} all={bed.questions} {entities} info={bed.info || bed.knobs.sections === 'fold' ? infoQuestions : []} variant="default" signed editable={bed.knobs.edit === 'on'} pinnable grouped />
    </div>
  {:else}
    <p class="empty">Add candidates to compare them.</p>
  {/if}
</div>

<style>
  .page { max-width: 1040px; margin: 0 auto; padding: 0 12px 96px; }
  h1 { font-size: 24px; margin: 16px 0 12px; text-align: start; }
  .people { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  .people li { display: flex; align-items: center; border: 1px solid var(--color-base-300); border-radius: 99px; }
  .person { display: flex; align-items: center; gap: 8px; padding: 3px 0 3px 4px; font-size: 14px; cursor: pointer; }
  .remove { width: 36px; height: 44px; font-size: 20px; color: var(--color-secondary); cursor: pointer; }
  .add { min-height: 46px; padding: 0 16px; color: var(--color-primary); font-weight: 700; cursor: pointer; }
  .choose { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px; margin-top: 12px; max-height: 260px; overflow-y: auto; border: 1px solid var(--color-base-300); border-radius: 12px; padding: 8px; }
  .choose button { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; text-align: start; cursor: pointer; }
  .info { display: flex; align-items: center; gap: 12px; min-height: 44px; margin: -8px 0 12px; font-size: 14px; cursor: pointer; }
  .info input { width: 22px; height: 22px; accent-color: var(--color-primary); }
  .sort { display: flex; align-items: center; gap: 12px; margin: 16px 0; font-size: 14px; }
  select { flex: 1; max-width: 320px; min-width: 0; min-height: 44px; border: 1px solid var(--color-base-300); border-radius: 8px; padding: 0 12px; background: var(--color-base-100); font-size: 16px; }
  .frame { --table-top: 56px; margin-inline: -12px; }
  .empty { padding: 40px; text-align: center; color: var(--color-secondary); }
</style>
