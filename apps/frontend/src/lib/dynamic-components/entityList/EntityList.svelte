<!--
@component Show a list of possibly wrapped entities with pagination and defined actions.

### Dynamic component

This is a dynamic component, because it renders the dynamic `EntityCard` component.

### Properties

- `cards`: The properties for the `EntityCard`s to show. As many stay shown when only their order or scores change.
- `itemsPerPage`: The number of entities to display on each page of the list. @default `50`
- `currentId`: The id of the entity that is open beside the list, whose card is marked.
- `currentAction`: What a press on the card of the open entity does instead of opening it, such as a link to the page without it.
- `itemsTolerance`: The fraction of `itemsPerPage` that can be exceeded on the last page to prevent showing a short last page. @default `0.2`
- `compact`: Whether to list the entities in their `'compact'` cards, parted by lines, to pick from many. @default `false`
- `keepPages`: Whether the pages the user has loaded stay when other entities are listed, for a list that those picked leave one by one. @default `false`
- `scrollIntoView`: Whether to scroll loaded items into view. This may results in glitches when the list is contained in a modal. @default `true`
- Any valid attributes of a `<div>` element.

### Bindable properties

- `itemsShown`: The number of items currently shown in the list.

### Movement

When only the order of the cards changes, those in view slide to their new places. A card that enters or leaves the cards shown ranks below them, and slides in or out over the bottom of the screen. With reduced motion they change places at once.

### Accessibility

- After loading more items, focus moves to the first of them.

### Usage

```tsx
<h2>{itemsShown} candidates of {candidates.length}</h2>
<EntityList bind:itemsShown contents={candidates} actionCallBack={({id}) => getRoute.current({route: ROUTE.Candidate, id})}/>
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { flip } from 'svelte/animate';
  import { fly } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { EntityCard } from '#lib/dynamic-components/entityCard/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { nominationOrEntityId, unwrapEntity } from '#lib/utils/entities.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import type { AnimationConfig } from 'svelte/animate';
  import type { TransitionConfig } from 'svelte/transition';
  import type { EntityListProps } from './EntityList.type';

  let {
    cards,
    currentId,
    currentAction,
    itemsPerPage = 50,
    itemsTolerance = 0.2,
    itemsShown = $bindable(0),
    compact = false,
    keepPages = false,
    scrollIntoView = true,
    ...restProps
  }: EntityListProps = $props();

  const { t } = getComponentContext();

  let list: HTMLDivElement;

  ////////////////////////////////////////////////////////////////////
  // Pages
  ////////////////////////////////////////////////////////////////////

  /** The entities listed as one value, which stays the same when only their order or scores change. */
  const listed = $derived(
    cards
      .map(({ entity }) => nominationOrEntityId(entity))
      .toSorted()
      .join()
  );
  /** How many pages the user has loaded, and of which entities. Those of others start from the first page. */
  let loaded = $state.raw<{ listed: string; pages: number }>();
  const numPages = $derived(loaded && (keepPages || loaded.listed === listed) ? loaded.pages : 1);

  // Derived and not written by an effect: the cards slide only when the list is rendered once for each change.
  const numShown = $derived.by(() => {
    const end = numPages * itemsPerPage;
    return cards.length - end <= Math.ceil(itemsPerPage * itemsTolerance) ? cards.length : end;
  });
  const shown = $derived(cards.slice(0, numShown));

  $effect(() => {
    itemsShown = numShown;
  });

  let scrollTimeout: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(scrollTimeout));

  function showMore(): void {
    const firstNew = numShown;
    loaded = { listed, pages: numPages + 1 };
    if (!scrollIntoView) return;
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      const card = list?.children[firstNew];
      if (!(card instanceof HTMLElement)) return;
      card.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      card.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    }, DELAY.md);
  }

  ////////////////////////////////////////////////////////////////////
  // Movement
  ////////////////////////////////////////////////////////////////////

  /** Whether the last change only moved the cards about. After a filter, a search or a press of "Show more" none enters or leaves over the edge of the screen. */
  let isReorder = false;
  let before = '';
  $effect.pre(() => {
    const now = `${numShown} ${listed}`;
    isReorder = now === before;
    before = now;
  });

  function isInView({ top, bottom }: DOMRect): boolean {
    return bottom > 0 && top < innerHeight;
  }

  function move(node: Element, rects: { from: DOMRect; to: DOMRect }): AnimationConfig {
    const isSeen = isInView(rects.from) || isInView(rects.to);
    return isSeen && !prefersReducedMotion() ? flip(node, rects, { duration: DELAY.lg }) : { duration: 0 };
  }

  function pass(node: Element): TransitionConfig {
    const rect = node.getBoundingClientRect();
    // Not 0, with which Svelte 5.57 leaves a card in the page when others of the same change leave over time.
    if (!isReorder || !isInView(rect) || prefersReducedMotion()) return { duration: 1 };
    return fly(node, { y: innerHeight - rect.top, opacity: 1, duration: DELAY.lg });
  }
</script>

<div data-testid="entity-list" {...concatClass(restProps, 'flex flex-col')}>
  <!-- bind: keep — `list` is a plain let, read in the handler of "Show more" alone -->
  <div bind:this={list} class={['flex flex-col', compact ? 'divide-base-300 divide-y' : 'gap-md']}>
    {#each shown as item (nominationOrEntityId(item.entity))}
      {@const isCurrent = currentId === unwrapEntity(item.entity).entity.id}
      <!-- A card out of view costs nothing to lay out when the order changes. -->
      <div
        animate:move
        in:pass
        out:pass
        class={[
          compact ? '[contain-intrinsic-size:auto_4rem]' : 'rounded-md [contain-intrinsic-size:auto_12rem]',
          '[overflow-clip-margin:3rem] supports-[overflow-clip-margin:3rem]:[content-visibility:auto]',
          isCurrent && 'outline-primary outline-2'
        ]}>
        <EntityCard
          variant={compact ? 'compact' : undefined}
          {...item}
          current={isCurrent}
          action={(isCurrent ? currentAction : undefined) ?? item.action} />
      </div>
    {/each}
  </div>
  {#if numShown < cards.length}
    <Button
      onclick={showMore}
      class="mt-lg self-center"
      variant="main"
      data-testid="entity-list-show-more"
      text={t('entityList.showMore')} />
  {/if}
</div>
