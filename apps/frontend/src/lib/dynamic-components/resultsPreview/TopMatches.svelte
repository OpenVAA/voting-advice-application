<!--@component

# Top matches

The voter's best matches, drawn one below another or in a single row. When the ranking changes, a match that stays moves to its new place, one that enters slides in from beyond the right edge and one that drops out slides away over it. With reduced motion they change at once.

### Properties

- `matches`: The matches to list, best first.
- `layout`: `'list'` for one row for each match with its rank and name, or `'row'` for all of them side by side. Default: `'list'`
- `showScore`: Whether the match scores are shown. Default: `true`
- `onOpenEntity`: Called with the match the voter activated.
- `caption`: Replaces the text below the score in the `'row'` layout. By default that is the entity's short name, and only when an image is shown, as the avatar already shows the short name otherwise.
- Any valid attributes of an `<ol>` element.

### Accessibility

- Each match's button is named by its rank, name and score, in both layouts.
- There is no live region: a change in the ranking is not announced.

### Usage

```tsx
<TopMatches matches={top} layout="row" onOpenEntity={(match) => (previewEntity = match)} />
```
-->

<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fly } from 'svelte/transition';
  import { Avatar } from '#lib/components/avatar/index.ts';
  import { MatchScore } from '#lib/components/matchScore/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { nominationOrEntityId, unwrapEntity } from '#lib/utils/entities.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import type { TransitionConfig } from 'svelte/transition';
  import type { TopMatchesProps } from './TopMatches.type';

  let { matches, layout = 'list', showScore = true, onOpenEntity, caption, ...restProps }: TopMatchesProps = $props();

  const { t } = getVoterContext();

  let list = $state<HTMLElement>();

  const LAYOUT_CLASS = {
    // The padding, taken back by the margin, keeps the focus ring inside the clipped area
    list: 'gap-xs -mx-4 px-4 flex-col',
    row: 'flex-row'
  };

  const ITEM_CLASS = {
    list: 'gap-sm bg-base-200 hover:bg-base-300 ps-sm pe-md py-xs min-h-touch rounded-lg',
    row: 'min-h-touch min-w-0 flex-1 flex-col gap-2 rounded-lg py-4'
  };

  const BUTTON_CLASS =
    "cursor-pointer outline-none after:absolute after:inset-0 after:content-[''] text-md text-base-content font-normal";

  function duration(): number {
    return prefersReducedMotion() ? 0 : DELAY.lg;
  }

  /** Slides an item in from beyond the list's right edge, or out over it. */
  function slideFar(node: Element): TransitionConfig {
    return fly(node, { x: list?.clientWidth ?? 0, opacity: 1, duration: duration() });
  }

  function label(match: MaybeWrappedEntityVariant, rank: number): string {
    const { entity, match: matchResult } = unwrapEntity(match);
    return showScore && matchResult
      ? t('questions.resultsPreview.chipLabelWithScore', {
          rank,
          name: entity.name,
          score: t('components.matchScore.score', { score: matchResult.score })
        })
      : t('questions.resultsPreview.chipLabel', { rank, name: entity.name });
  }
</script>

<!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
<ol
  bind:this={list}
  role="list"
  {...concatClass(restProps, `m-0 flex list-none overflow-x-clip p-0 ${LAYOUT_CLASS[layout]}`)}>
  {#each matches as match, i (nominationOrEntityId(match))}
    {@const { entity, match: matchResult } = unwrapEntity(match)}
    <li
      animate:flip={{ duration: duration() }}
      transition:slideFar
      data-testid="voter-questions-preview-item"
      class="has-[:focus-visible]:outline-base-content relative flex items-center has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 {ITEM_CLASS[
        layout
      ]}">
      {#if layout === 'list'}
        <span aria-hidden="true" class="text-base-content w-24 shrink-0 text-center text-sm font-bold">
          {t('questions.resultsPreview.rank', { rank: i + 1 })}
        </span>
        <Avatar entity={match} size="sm" aria-hidden="true" />
        <!-- The row draws the focus ring, and the button's `::after` makes the whole row its hit area. -->
        <button
          type="button"
          data-testid="voter-questions-preview-chip"
          aria-label={label(match, i + 1)}
          onclick={() => onOpenEntity(match)}
          class="min-w-0 grow text-start break-words {BUTTON_CLASS}">
          <span>{entity.name}</span>
        </button>
      {:else}
        <button
          type="button"
          data-testid="voter-questions-preview-chip"
          aria-label={label(match, i + 1)}
          title={entity.name}
          onclick={() => onOpenEntity(match)}
          class={BUTTON_CLASS}>
          <Avatar entity={match} size="sm" aria-hidden="true" />
        </button>
      {/if}
      {#if showScore && matchResult}
        <MatchScore
          score={matchResult.score}
          showLabel={false}
          aria-hidden="true"
          class="pointer-events-none shrink-0" />
      {/if}
      {#if layout === 'row'}
        {#if caption}
          {@render caption(match)}
        {:else if entity.image}
          <span aria-hidden="true" class="text-secondary max-w-full truncate text-xs">{entity.shortName}</span>
        {/if}
      {/if}
    </li>
  {/each}
</ol>
