<!-- The comparison of the bookmarked: a page that needs more width of its own before anything stands beside it. -->
<script lang="ts">
  import { Avatar } from '#lib/components/avatar/index.ts';
  import { EntityComparison } from '#lib/dynamic-components/entityComparison/index.ts';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/openEntityDrawer.svelte.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { currentMatch } from '#lib/utils/matches.ts';
  import { infoQuestions } from '../../048-answer-table-test-bed/src/data';
  import { answers, bed, bookmarks, pinnedQuestions, questions, questionWeights } from './bed.svelte';
  import { usePageWidth } from './column.svelte';

  usePageWidth(44);

  const compared = $derived(
    bookmarks.items.map(({ entityId }) => bed.matches.find((m) => unwrapEntity(m as never).entity.id === entityId)!) as unknown as Array<MaybeWrappedEntityVariant>
  );
  let opened = $state.raw<MaybeWrappedEntityVariant>();
  openEntityDrawer(
    () => opened && currentMatch({ e: { candidate: bed.matches } } as never, opened),
    () => (opened = undefined)
  );
</script>

<section>
  <h1 tabindex="-1">Compare</h1>
  <ul role="list" aria-label="Compared candidates">
    {#each compared as item (unwrapEntity(item).entity.id)}
      <li>
        <button aria-current={opened && unwrapEntity(opened).entity.id === unwrapEntity(item).entity.id ? 'true' : undefined} onclick={() => (opened = item)}>
          <Avatar entity={item} size="sm" aria-hidden="true" />{unwrapEntity(item).entity.name}
        </button>
      </li>
    {/each}
  </ul>
  {#if compared.length < 2}
    <p>Bookmark at least two candidates in the results.</p>
  {:else}
    <div class="table"><EntityComparison entities={compared} {questions} {infoQuestions} {answers} {questionWeights} {pinnedQuestions} editable /></div>
  {/if}
</section>

<style>
  section { padding: 16px 0 32px; }
  h1, p { text-align: center; }
  ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; padding: 12px; margin: 0; list-style: none; }
  li button { display: flex; align-items: center; gap: 8px; min-height: 44px; padding-inline-end: 12px; border: 1px solid var(--color-secondary); border-radius: 12px; overflow: hidden; background: var(--color-base-100); font-size: 14px; cursor: pointer; }
  li button[aria-current] { outline: 3px solid var(--color-primary); }
  .table { background: var(--color-base-100); border-radius: 16px; padding-block: 16px; }
</style>
