<!--
@component Spike 044: a preference-order answer, read-only. Fills `InfoAnswer`'s `TODO[preferenceOrder]` branch; with `otherAnswer` it is the comparison shown on an entity's opinions (voter vs. candidate).

Items the answer does not rank are listed after the ranked ones as "Not ranked".
-->
<script lang="ts">
  import type { Id } from '@openvaa/core';

  type Item = { id: Id; label: string };

  let {
    items,
    answer,
    otherAnswer,
    otherLabel = 'You',
    asTag = false
  }: {
    items: Array<Item>;
    answer: Array<Id>;
    otherAnswer?: Array<Id>;
    otherLabel?: string;
    asTag?: boolean;
  } = $props();

  const ranked = $derived(answer.flatMap((id) => items.find((i) => i.id === id) ?? []));
  const unranked = $derived(items.filter((i) => !answer.includes(i.id)));
  function otherRank(id: Id) {
    return otherAnswer ? otherAnswer.indexOf(id) + 1 : 0;
  }
</script>

<ol class="gap-xs flex flex-col" class:list-decimal={!asTag} class:ps-lg={!asTag} data-testid="ranking-display">
  {#each ranked as item (item.id)}
    <li class:vaa-tag={asTag}>
      {item.label}
      {#if otherAnswer}
        <span class="badge badge-sm badge-outline ms-sm">
          {otherLabel}: {otherRank(item.id) ? `#${otherRank(item.id)}` : 'not ranked'}
        </span>
      {/if}
    </li>
  {/each}
</ol>
{#if unranked.length}
  <p class="mt-xs text-secondary text-sm">Not ranked: {unranked.map((i) => i.label).join(', ')}</p>
{/if}
