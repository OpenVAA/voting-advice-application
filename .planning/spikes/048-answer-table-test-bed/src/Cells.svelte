<!-- A row with a cell for the voter and one for each candidate, under its own pictures unless the page has a row of them. -->
<script lang="ts">
  import Marker from './Marker.svelte';
  import Sideways from './Sideways.svelte';
  import type { Snippet } from 'svelte';
  import type { AnyEntityVariant } from '@openvaa/data';

  let {
    label,
    entities,
    header = false,
    names = false,
    commented,
    you,
    cell
  }: {
    /** The name of the part that scrolls sideways. */
    label: string;
    entities: Array<AnyEntityVariant>;
    header?: boolean;
    /** Whether the pictures have the candidates' names under them. */
    names?: boolean;
    /** Whether an entity's picture is marked for its comment. */
    commented?: (entity: AnyEntityVariant) => boolean;
    /** The voter's cell. Without it there is no column for the voter. */
    you?: Snippet;
    cell: Snippet<[AnyEntityVariant]>;
  } = $props();
</script>

{#snippet row()}
  <div class="cells">
    {#if you}<div class="you-cell">{@render you()}</div>{/if}
    {#each entities as e (e.id)}<div class="cell theirs"><span class="sr-only">{e.name}: </span>{@render cell(e)}</div>{/each}
  </div>
{/snippet}

{#if header}
  <Sideways {label}>
    <div class="own-columns" style:--n={entities.length + (you ? 1 : 0)}>
      <div class="cells heads" aria-hidden="true">
        {#if you}<span class="you-cell you" data-you>You</span>{/if}
        {#each entities as e (e.id)}<span class="who"><Marker entity={e} commented={commented?.(e)} />{#if names}<span>{e.name}</span>{/if}</span>{/each}
      </div>
      {@render row()}
    </div>
  </Sideways>
{:else}
  {@render row()}
{/if}

<style>
  .theirs { position: relative; }
  .heads { align-items: end; padding-bottom: 4px; font-size: 12px; line-height: 1.2; color: var(--color-secondary); }
  .heads > .you { text-align: center; font-size: 14px; font-weight: 700; color: var(--color-primary); }
  .who { display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; min-width: 0; overflow-wrap: anywhere; }
</style>
