<!-- One candidate's opinions beside the voter's, where the voter answers with the answering flow's buttons. -->
<script lang="ts">
  import EntityCard from '#lib/dynamic-components/entityCard/EntityCard.svelte';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import AnswerTable from './AnswerTable.svelte';
  import { bed } from './bed.svelte';
  import { nominations } from './data';

  let { id = $bindable() }: { id: string } = $props();

  const match = $derived(bed.matches.find((m) => unwrapEntity(m as never).entity.id === id)!);
  const entity = $derived(unwrapEntity(match as never).entity);
  let cardHeight = $state(0);
</script>

<div class="page">
  <label class="pick">Candidate
    <select bind:value={id}>
      {#each nominations as n (n.id)}<option value={n.entity.id}>{n.entity.name}</option>{/each}
    </select>
  </label>
  <div class="card" bind:offsetHeight={cardHeight}><EntityCard entity={match as never} action={false} variant="details" headerOnly /></div>
  <div class="frame" style:--table-top="{55 + cardHeight}px">
    <AnswerTable questions={bed.questions} entities={[entity]} variant="default" pinnable grouped />
  </div>
</div>

<style>
  .page { max-width: 640px; margin: 0 auto; padding: 16px 16px 96px; }
  .pick { display: flex; align-items: center; gap: 12px; font-size: 14px; }
  select { flex: 1; min-width: 0; min-height: 44px; border: 1px solid var(--color-base-300); border-radius: 8px; padding: 0 12px; background: var(--color-base-100); font-size: 16px; }
  .card { margin: 12px -16px 0; padding-inline: 16px; position: sticky; top: 56px; z-index: 5; background: var(--color-base-100); border-bottom: 1px solid var(--color-base-300); }
  .frame { margin-inline: -16px; }
</style>
