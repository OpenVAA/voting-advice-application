<!--
@component The entities that can be compared as small cards, with checkboxes that leave them out of the comparison and take them back.

The title says how many are compared, and stands where the text of the button that opened the comparison did, so a press on it closes the comparison as well. For the keyboard and assistive technology there is the close button.

### Dynamic component

This is a dynamic component, because it uses the tracking and messages of `AppContext` through its parts.

### Properties

- `entities`: The entities that can be compared, of one type and election.
- `leftOut`: The ids of the nominations left out of the comparison.
- `closeHref`: The address of what the closed comparison gives way to.
- `focusOnNav`: Whether the close button takes the focus after the navigation that opened the comparison. Default: `false`
- Any valid attributes of a `<section>` element

### Callbacks

- `onToggle`: Called with the id of a nomination when the user leaves it out or takes it back.
- `onOpen`: Called with an entity when the user presses its card.
- `onAdd`: Called when the user wants to add entities. Without it there is no button for that.

### Usage

```tsx
<ComparisonPicker {entities} {leftOut} closeHref={getRoute.current('Bookmarks')} onToggle={toggle} onOpen={open} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { EntityTag } from '#lib/components/entityTag/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { AnswerMarker, entityAnswerer } from '#lib/components/questions/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { nominationOrEntityId, unwrapEntity } from '#lib/utils/entities.ts';
  import { goto } from '$app/navigation';
  import type { ComparisonPickerProps } from './ComparisonPicker.type';

  let {
    entities,
    leftOut,
    onToggle,
    onOpen,
    onAdd,
    closeHref,
    focusOnNav = false,
    ...restProps
  }: ComparisonPickerProps = $props();

  const { t } = getAppContext();
  const titleId = $props.id();

  const cards = $derived(
    entities.map((item) => {
      const { entity, nomination } = unwrapEntity(item);
      const id = nominationOrEntityId(item);
      return { id, item, entity, parent: nomination?.parentNomination, isIn: !leftOut.has(id) };
    })
  );
  const type = $derived(cards[0]?.entity.type ?? 'candidate');
  const numCompared = $derived(cards.filter(({ isIn }) => isIn).length);
  const cardIds = $derived(cards.map(({ id }) => id).join());

  /** Makes the list as wide as its widest row, as a list that wraps would otherwise take all the room there is. */
  function fitRows(list: HTMLElement): () => void {
    // Run again for others, on the same list, so that a dialog can return the focus to the button in it
    void [cardIds, !!onAdd];
    function fit(): void {
      list.style.width = '';
      const rects = [...list.children].map((child) => child.getBoundingClientRect());
      if (!rects.length) return;
      const end = Math.max(...rects.map(({ right }) => right));
      const start = Math.min(...rects.map(({ left }) => left));
      list.style.width = `${Math.ceil(end - start)}px`;
    }
    const observer = new ResizeObserver(fit);
    const container = list.closest('section')?.parentElement;
    if (container) observer.observe(container);
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }
</script>

<section
  aria-labelledby={titleId}
  data-testid="bookmarks-compare-picker"
  {...concatClass(restProps, 'bg-base-300 relative mx-auto w-fit rounded-lg px-12 pb-12')}>
  <!-- svelte-warning: accepted — pressing the title is a pointer shortcut for the close button beside it, which the keyboard reaches. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <h2
    id={titleId}
    onclick={() => goto(closeHref, { reset: false })}
    class="min-h-touch text-md flex cursor-pointer items-center justify-center gap-6 px-32 font-bold">
    <Icon name="compare" />
    {numCompared
      ? t('bookmarks.compare.comparing', {
          entities: t(`results.${type}.numShown`, { numShown: numCompared })
        })
      : t('bookmarks.compare.open')}
  </h2>
  <Button
    href={closeHref}
    variant="icon"
    icon="close"
    text={t('bookmarks.compare.close')}
    class="!absolute end-0 top-0"
    data-sveltekit-reset={false}
    data-focus-on-nav={focusOnNav || undefined}
    data-testid="bookmarks-compare-close" />
  <ul
    {@attach fitRows}
    role="list"
    aria-label={t('bookmarks.compare.who')}
    class="mx-auto my-0 flex max-w-full list-none flex-wrap justify-center gap-6 p-0">
    {#each cards as { id, item, entity, parent, isIn } (id)}
      <li
        class={[
          'compared border-base-100 relative flex w-[6.75rem] flex-col items-center rounded-md border transition-colors motion-reduce:transition-none',
          isIn ? '[--card:var(--color-base-100)]' : '[--card:var(--color-base-300)]'
        ]}
        data-testid="bookmarks-compare-entity">
        <!-- Its press area is the whole card, under the checkbox -->
        <button
          type="button"
          class="focus-visible:after:outline-base-content flex w-full grow cursor-pointer flex-col items-center gap-4 px-4 pt-8 text-center text-sm outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-offset-1"
          data-testid="bookmarks-compare-open-entity"
          onclick={() => onOpen?.(item)}>
          <AnswerMarker answerer={entityAnswerer(item)} />
          <span class="w-full font-bold wrap-break-word hyphens-auto">{entity.name}</span>
          {#if parent}<EntityTag entity={parent} variant="short" hideParent class="text-xs" />{/if}
        </button>
        <label class="h-touch z-1 flex w-full shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            class="checkbox checkbox-primary checkbox-sm"
            checked={isIn}
            aria-label={t('bookmarks.compare.include', { name: entity.name })}
            onchange={() => onToggle?.(id)} />
        </label>
      </li>
    {/each}
    {#if onAdd}
      <li class="flex min-h-[7rem] w-[6.75rem]">
        <button
          type="button"
          class="text-primary hover:bg-base-100 focus-visible:outline-base-content flex w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-md px-4 text-center font-bold outline-offset-1 transition-colors focus-visible:outline-2 motion-reduce:transition-none"
          aria-haspopup="dialog"
          data-testid="bookmarks-compare-add"
          onclick={onAdd}><Icon name="add" />{t('bookmarks.add.more')}</button>
      </li>
    {/if}
  </ul>
  <div role="status">
    {#if !numCompared}
      <p class="mt-8 mb-0 text-center">{t('bookmarks.compare.needOne')}</p>
    {/if}
  </div>
</section>

<style>
  .compared {
    background-color: var(--card);
  }
  @media (hover: hover) {
    .compared:hover {
      background-color: color-mix(in oklab, var(--card), var(--color-base-content) 12%);
    }
  }
</style>
