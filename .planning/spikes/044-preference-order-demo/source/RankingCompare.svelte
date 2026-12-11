<!--
@component Spike 044: an entity's preference order beside the voter's, as `EntityOpinions` would show it. A table, so a screen reader reads each rank as a row header and each side as a column header.

- The rank numbers are on the left only, in a column as wide as the largest rank.
- The entity is on the left and the voter on the right, headed with the Likert display labels: the entity's short name and `questions.answers.yourAnswer`.
- Where both rank the same item at a rank, it spans both columns. Screen readers name a spanned cell by its first column header only (VoiceOver read just the entity's), so the cell lists both headers in `headers` and starts with hidden text naming both sides in the Likert display's both-picked form, "You & {entity}".
- Items wrap, align to the top of their cell and fill its width. Items a side did not rank are listed after the ranks.
-->
<script lang="ts">
  import { t } from '#lib/i18n/wrapper.ts';
  import { RankNumber } from '#lib/components/ranking/index.ts';
  import type { Id } from '@openvaa/core';

  type Item = { id: Id; label: string };

  let {
    items,
    entityAnswer,
    voterAnswer,
    entityLabel,
    caption
  }: {
    items: Array<Item>;
    entityAnswer: Array<Id>;
    voterAnswer: Array<Id>;
    entityLabel: string;
    /** The table's name, e.g. the question text. Read by screen readers only. */
    caption: string;
  } = $props();

  const uid = $props.id();
  const entityHeader = `${uid}-entity`;
  const voterHeader = `${uid}-voter`;
  function rankHeader(r: number) {
    return `${uid}-rank-${r}`;
  }

  const byId = $derived(new Map(items.map((i) => [i.id, i])));
  const rows = $derived(
    Array.from({ length: Math.max(entityAnswer.length, voterAnswer.length) }, (_, r) => ({
      entity: byId.get(entityAnswer[r]),
      voter: byId.get(voterAnswer[r])
    }))
  );
  function unranked(answer: Array<Id>) {
    return items.filter((i) => !answer.includes(i.id)).map((i) => i.label);
  }
  const entityUnranked = $derived(unranked(entityAnswer));
  const voterUnranked = $derived(unranked(voterAnswer));

  const labelClass = 'text-secondary text-xs font-normal uppercase';
  const cardClass = 'rounded-md bg-base-200 px-sm py-xs break-words';
</script>

{#snippet card(item: Item | undefined, hiddenPrefix?: string)}
  {#if item}
    <div class={cardClass} data-testid="ranking-compare-item">
      {#if hiddenPrefix}<span class="sr-only">{hiddenPrefix}</span>{/if}{item.label}
    </div>
  {/if}
{/snippet}

<table class="border-spacing-x-sm w-full table-fixed border-separate border-spacing-y-8" data-testid="ranking-compare">
  <colgroup>
    <!-- A fixed layout splits the two answer columns evenly; the rank column is as wide as the largest rank's digits. -->
    <col style:width="{String(items.length).length * 1.2}ch" />
    <col />
    <col />
  </colgroup>
  <caption class="sr-only">{caption}</caption>
  <thead>
    <tr>
      <th class="sr-only">Rank</th>
      <th class="{labelClass} text-start align-bottom" scope="col" id={entityHeader}>{entityLabel}</th>
      <th class="{labelClass} text-start align-bottom" scope="col" id={voterHeader}
        >{t('questions.answers.yourAnswer')}</th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row, r}
      <tr data-testid="ranking-compare-row">
        <th class="py-xs align-top" scope="row" id={rankHeader(r)}>
          <span class="sr-only">{r + 1}</span><RankNumber n={r + 1} max={items.length} />
        </th>
        {#if row.entity && row.entity === row.voter}
          <td class="align-top" colspan="2" headers="{rankHeader(r)} {entityHeader} {voterHeader}" data-shared>
            {@render card(row.entity, `${t('questions.answers.yourAnswer')} & ${entityLabel}: `)}
          </td>
        {:else}
          <td class="align-top">{@render card(row.entity)}</td>
          <td class="align-top">{@render card(row.voter)}</td>
        {/if}
      </tr>
    {/each}
    {#if entityUnranked.length || voterUnranked.length}
      <tr class="text-secondary text-sm">
        <th class="align-top" scope="row"><span class="sr-only">Not ranked</span></th>
        <td class="align-top"
          >{#if entityUnranked.length}Not ranked: {entityUnranked.join(', ')}{/if}</td>
        <td class="align-top"
          >{#if voterUnranked.length}Not ranked: {voterUnranked.join(', ')}{/if}</td>
      </tr>
    {/if}
  </tbody>
</table>
