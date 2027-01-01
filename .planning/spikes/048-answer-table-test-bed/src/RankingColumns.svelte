<!-- Several rankings beside each other: a column for each and a row for each rank, with the item cards of the app's ranking views. -->
<script lang="ts">
  import { rankCardClass } from '#lib/components/ranking/rankingClasses.ts';
  import RankNumber from '#lib/components/ranking/RankNumber.svelte';
  import CommentDot from './CommentDot.svelte';
  import Marker from './Marker.svelte';
  import Sideways from './Sideways.svelte';
  import type { AnyEntityVariant } from '@openvaa/data';
  import type { Choice } from './questions';

  let {
    caption,
    columns,
    bare = false,
    names = false,
    onShadedBg = false,
    commented
  }: {
    caption: string;
    /** The rankings in order; one without an entity is the voter's own. */
    columns: Array<{ entity?: AnyEntityVariant; ranked: Array<Choice> }>;
    /** Whether the columns stand under a row of names that the page already has, which leaves out their pictures and gives every column an equal share. */
    bare?: boolean;
    /** Whether the pictures have the candidates' names under them. */
    names?: boolean;
    onShadedBg?: boolean;
    /** Whether an entity's ranking is marked for its comment. */
    commented?: (entity: AnyEntityVariant) => boolean;
  } = $props();

  const own = $derived(columns.find((c) => !c.entity)?.ranked);
  const ranks = $derived(Math.max(0, ...columns.map((c) => c.ranked.length)));
  let width = $state(0);
  /** The voter's column stays in view while the page's own columns scroll, so it is not merged when they are at their narrowest. */
  const keepsOwn = $derived(bare && width / columns.length < 90);
  /** The cells of a rank, one for all neighbouring columns with the same item. */
  function cells(rank: number) {
    const out: Array<{ who: Array<AnyEntityVariant | undefined>; item?: Choice }> = [];
    for (const { entity, ranked } of columns) {
      const last = out.at(-1);
      if (last?.item && last.item.id === ranked[rank]?.id && !(keepsOwn && !last.who[0])) last.who.push(entity);
      else out.push({ who: [entity], item: ranked[rank] });
    }
    return out;
  }
</script>

{#snippet table()}
  <table class:bare class:many={columns.length > 3} style:--n={columns.length} bind:offsetWidth={width} data-ranking-columns>
    <caption class="sr-only">{caption}</caption>
    <thead>
      <tr>
        {#if !bare}<th scope="col" class="rank"><span class="sr-only">Rank</span></th>{/if}
        {#each columns as { entity }, i (i)}
          <th scope="col">{#if entity}{#if !bare}<Marker {entity} commented={commented?.(entity)} />{:else if commented?.(entity)}<CommentDot />{/if}<span class={names && !bare ? 'name' : 'sr-only'}>{entity.name}</span>{:else}<span class="you" class:sr-only={bare} data-you>You</span>{/if}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each { length: ranks }, rank}
        <tr>
          {#if !bare}<th scope="row" class="rank"><span class="sr-only">{rank + 1}</span><RankNumber rank={rank + 1} max={ranks} /></th>{/if}
          {#each cells(rank) as { who, item }, i (i)}
            {@const yours = !who[0]}
            <td colspan={who.length} class:you-cell={bare && yours && who.length === 1} class:yours data-own={yours || undefined}>
              {#snippet label()}{#if who.length > 1}<span class="sr-only">{who.map((e) => e?.name ?? 'You').join(', ')}: </span>{/if}{#if bare}<b>{rank + 1}</b>{/if} {item!.label}{/snippet}
              {#if item}<div class="card {rankCardClass(onShadedBg)}" class:same={own?.[rank]?.id === item.id}>{@render label()}</div>{:else if rank === 0}<span class="none">–</span>{/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#if bare}{@render table()}{:else}<Sideways label={caption}>{@render table()}</Sideways>{/if}

<style>
  table { table-layout: fixed; width: 100%; min-width: calc(var(--n) * 84px + 24px); border-collapse: separate; border-spacing: 4px 6px; font-size: 14px; line-height: 1.3; }
  /* Its spacing is that of the columns above it, with the outer edges left out */
  table.bare { min-width: 0; width: calc(100% + 8px); margin-inline: -4px; font-size: 12px; border-spacing: 4px; }
  thead th { position: relative; }
  th { font-weight: 700; padding: 0; text-align: center; vertical-align: middle; }
  .rank { width: 20px; position: sticky; left: 0; background: var(--around, var(--color-base-100)); z-index: 1; }
  td { padding: 0; height: 1px; text-align: center; }
  .card { height: 100%; text-align: start; overflow-wrap: anywhere; hyphens: auto; }
  .bare .card { padding: 4px; }
  .many { font-size: 13px; }
  .many .card { padding: 4px; }
  .bare b { display: block; }
  .yours { color: var(--color-primary); font-weight: 700; }
  .same { color: var(--color-primary); font-weight: 700; }
  .you { color: var(--color-primary); }
  .name { display: block; font-size: 12px; line-height: 1.2; font-weight: 400; color: var(--color-secondary); }
  .none { color: var(--color-secondary); }
</style>
