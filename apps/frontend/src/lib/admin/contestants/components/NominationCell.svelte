<!--@component

# Contestant nomination cell

One cell of the contestant list: a contestant's nominations in one election.

- One nomination reads as its election symbol, its parent (a candidate's party, a party's alliance) and its constituency, joined by `·`, with a check when it is confirmed. Its confirmation is also stated in visually hidden text.
- Two or more read as their count.
- None leave the cell empty.

### Properties

- `nominations`: the row's nominations in the column's election.
- `parentLabel`: what the parent is, the title of its name.
- Any valid attributes of a `<td>` element.

### Usage

```tsx
<NominationCell nominations={row.nominations.filter((n) => n.election_id === id)} parentLabel="adminApp.contestants.columns.party" />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { NominationCellProps } from './ContestantTable.type';

  let { nominations, parentLabel, ...restProps }: NominationCellProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const only = $derived(nominations.length === 1 ? nominations[0] : undefined);

  /** The parts of a single nomination that it has, in reading order. */
  const parts = $derived.by<Array<{ text: string; title?: string }>>(() => {
    if (!only) return [];
    return [
      {
        text: only.election_symbol ? t('adminApp.contestants.nomination.symbol', { symbol: only.election_symbol }) : ''
      },
      { text: translate(only.parent_name, ctx.locale), title: t(parentLabel) },
      { text: translate(only.constituency_name, ctx.locale) }
    ].filter((part) => part.text !== '');
  });
</script>

<td {...concatClass(restProps, 'whitespace-nowrap')} data-testid="admin-contestants-nomination-cell">
  {#if only}
    {#each parts as part, index (index)}
      {#if index > 0}{' · '}{/if}<span title={part.title}>{part.text}</span>
    {/each}
    {#if only.confirmed}
      <span aria-hidden="true" class="text-success">✓</span><span class="sr-only"
        >{t('adminApp.contestants.nomination.confirmed')}</span>
    {:else}
      <span class="sr-only">{t('adminApp.contestants.nomination.unconfirmed')}</span>
    {/if}
  {:else if nominations.length > 1}
    {t('adminApp.contestants.nomination.count', { count: nominations.length })}
  {/if}
</td>
