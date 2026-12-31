<!--@component
A dialog from which the voter bookmarks more entities of one type and election: a list with a search, without those already bookmarked. A press on an entity bookmarks it, and the dialog stays open for the next one.

### Dynamic component

This is a dynamic component, because it accesses the `VoterContext` and renders the dynamic `EntityList`.

### Properties

- `entities`: All entities of the type and election in the order to list them, each wrapped in its nomination or match.
- `entityType`: Their type.
- `numCompared`: How many entities are compared, while a comparison is in view.
- `onAdd`: Callback for when the user has bookmarked an entity, with the id of its nomination.
- `onClose`: Callback for when the dialog has closed.

### Bindable functions

- `open`: Opens the dialog.

### Accessibility

- The focus starts on the sentence below the title and not in the search field, which would open a phone's keyboard over the list. It then tells who was added.
- An added entity leaves the list, and the focus moves to the next one. A status tells who was added once that one is being read. When no one is left, the focus moves to the sentence instead.

### Usage

```tsx
<Button onclick={() => addBookmarks?.open()} text="Add more" />
<AddBookmarks bind:this={addBookmarks} entities={matches} entityType="candidate" />
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { EntityList, EntityListControls } from '#lib/dynamic-components/entityList/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import type { AddBookmarksProps } from './AddBookmarks.type';

  let { entities, entityType, numCompared, onAdd, onClose }: AddBookmarksProps = $props();

  const { bookmarks, t } = getVoterContext();
  const infoId = $props.id();
  const announcer = createLiveAnnouncer();

  let modal = $state<Modal>();
  let list = $state<HTMLElement>();
  /** The list costs nothing while the dialog is closed, but stays while it fades out. */
  let hasContent = $state(false);
  let emptying: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(emptying));

  let lastAdded = $state<string>();
  const addedText = $derived.by(() => {
    if (!lastAdded) return undefined;
    const added = t('bookmarks.add.added', { name: lastAdded });
    if (!numCompared) return added;
    const entities = t(`results.${entityType}.numShown`, { numShown: numCompared });
    return `${added} ${t('bookmarks.compare.comparing', { entities })}`;
  });
  let found = $state.raw<Array<MaybeWrappedEntityVariant>>([]);
  const addable = $derived(
    hasContent
      ? entities.filter((item) => {
          const { nomination } = unwrapEntity(item);
          return nomination && !bookmarks.isBookmarked(nomination);
        })
      : []
  );

  /** Opens the dialog. */
  export function open(): void {
    clearTimeout(emptying);
    lastAdded = undefined;
    announcer.announce('');
    hasContent = true;
    modal?.openModal();
  }

  function handleClose(): void {
    emptying = setTimeout(() => (hasContent = false), DELAY.md);
    onClose?.();
  }

  function add(item: MaybeWrappedEntityVariant, { currentTarget }: MouseEvent): void {
    const { entity, nomination } = unwrapEntity(item);
    if (!nomination || bookmarks.isBookmarked(nomination)) return;
    // The pressed card leaves the list, and would take the focus with it.
    const buttons = [...(list?.querySelectorAll('button') ?? [])];
    const index = buttons.indexOf(currentTarget as HTMLButtonElement);
    const next = buttons[index + 1] ?? buttons[index - 1];
    (next ?? document.getElementById(infoId))?.focus({ preventScroll: true });
    bookmarks.toggle(nomination);
    lastAdded = entity.name;
    onAdd?.(nomination.id);
    // Without a next one the focus is on the visible sentence, which is read as it is.
    announcer.announce((next && addedText) ?? '');
  }
</script>

<Modal
  bind:this={modal}
  title={t(`bookmarks.add.title.${entityType}`)}
  autofocusId={infoId}
  boxClass="flex h-[min(85dvh,44rem)] flex-col overflow-hidden sm:max-w-xl"
  onClose={handleClose}
  data-testid="bookmarks-add">
  <p class="sr-only" role="status">{announcer.message}</p>
  {#if hasContent}
    <p id={infoId} tabindex="-1" class="-mt-md mb-md text-center outline-none" data-testid="bookmarks-add-status">
      {addedText ?? t('bookmarks.add.info')}
    </p>
    {#if addable.length}
      <EntityListControls
        entities={addable}
        onUpdate={(results) => (found = results)}
        class="[&_.input]:w-full [&_.input]:max-w-none" />
    {:else}
      <p class="text-secondary text-center">{t('bookmarks.add.none')}</p>
    {/if}
    <div bind:this={list} class="-mx-12 min-h-0 grow overflow-y-auto">
      <EntityList
        cards={found.map((entity) => ({
          entity,
          action: (event) => add(entity, event),
          actionHint: { icon: 'add', label: t('bookmarks.add.one', { name: unwrapEntity(entity).entity.name }) }
        }))}
        compact
        keepPages
        scrollIntoView={false} />
    </div>
    <Button
      onclick={() => modal?.closeModal()}
      variant="main"
      text={t('questions.editing.done')}
      class="mt-md max-w-sm shrink-0 self-center"
      data-testid="bookmarks-add-done" />
  {/if}
</Modal>
