<!-- `EntityList` with its shown cards derived instead of written by an effect, so that each change is one pass over the list. `paged` keeps today's groups of 50, `flat` has one list. -->
<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade, fly } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { EntityCard } from '#lib/dynamic-components/entityCard/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { bed } from './bed.svelte';
  import type { AnimationConfig } from 'svelte/animate';
  import type { TransitionConfig } from 'svelte/transition';

  let { cards, itemsPerPage = 50, itemsTolerance = 0.2 }: { cards: Array<{ entity: any }>; itemsPerPage?: number; itemsTolerance?: number } = $props();

  let numPages = $state(1);
  let list = $state<HTMLElement>();

  const numShown = $derived.by(() => {
    const end = numPages * itemsPerPage;
    return cards.length - end <= Math.ceil(itemsPerPage * itemsTolerance) ? cards.length : end;
  });
  const shown = $derived(cards.slice(0, numShown));
  const groups = $derived(bed.knobs.list === 'flat' ? [shown] : Array.from({ length: Math.ceil(shown.length / itemsPerPage) }, (_, i) => shown.slice(i * itemsPerPage, (i + 1) * itemsPerPage)));

  function keyOf(item: any): string {
    const { entity, nomination } = unwrapEntity(item);
    return nomination?.id ?? entity.id;
  }
  const duration = () => (prefersReducedMotion() ? 0 : Number(bed.knobs.duration));
  const inView = ({ top, bottom }: DOMRect) => bottom > 0 && top < innerHeight;

  function move(node: Element, rects: { from: DOMRect; to: DOMRect }): AnimationConfig {
    if (bed.knobs.animate === 'view' && !inView(rects.from) && !inView(rects.to)) return { duration: 0 };
    return flip(node, rects, { duration: duration() });
  }
  /** Whether the last change moved the same candidates about. A filter, a search or "Show more" changes which are listed, and then none enters or leaves over the screen's edge. */
  let isReorder = false;
  let listed = '';
  $effect.pre(() => {
    const now = [numShown, ...cards.map(({ entity }) => keyOf(entity)).toSorted()].join();
    isReorder = now === listed;
    listed = now;
  });

  /** A card that enters or leaves those shown ranks below them, so it comes from below the screen and goes there. */
  function pass(node: Element): TransitionConfig {
    const rect = node.getBoundingClientRect();
    // Not 0: Svelte 5.57.1 never removes the cards of a change in which some leave at once and others over time
    if (!isReorder || bed.knobs.enter === 'none' || !inView(rect)) return { duration: 1 };
    if (bed.knobs.enter === 'fade') return fade(node, { duration: duration() || 1 });
    return fly(node, { y: innerHeight - rect.top, opacity: 1, duration: duration() || 1 });
  }
  function more(): void {
    const first = numShown;
    numPages++;
    setTimeout(() => list?.querySelectorAll<HTMLElement>('[data-card]')[first]?.scrollIntoView({ behavior: 'smooth' }), 100);
  }
</script>

<div bind:this={list} class="gap-md flex flex-col overflow-x-clip" data-testid="entity-list">
  {#each groups as group, g (g)}
    <div class="gap-md flex flex-col">
      {#each group as item (keyOf(item.entity))}
        <div data-card animate:move in:pass out:pass class="rounded-md [contain-intrinsic-size:auto_12rem] [content-visibility:auto] [overflow-clip-margin:3rem]">
          <EntityCard {...item} />
        </div>
      {/each}
    </div>
  {/each}
  {#if numShown < cards.length}
    <Button onclick={more} variant="main" class="mt-lg self-center" text="Show more" data-testid="entity-list-show-more" />
  {/if}
</div>
