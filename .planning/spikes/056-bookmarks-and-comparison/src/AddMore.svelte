<!-- A popup from which more entities of an election and a type are bookmarked, and so compared. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { slide } from 'svelte/transition';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { EntityCard } from '#lib/dynamic-components/entityCard/index.ts';
  import { EntityListControls } from '#lib/dynamic-components/entityList/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { compareMaybeWrappedEntities } from '#lib/utils/sorting.ts';
  import { bed } from './bed.svelte';

  let {
    electionId,
    type,
    comparing,
    onAdd
  }: { electionId: string; type: string; /** How many are compared, while the comparison is in view. */ comparing?: number; onAdd: (nominationId: string) => void } = $props();

  const { bookmarks, t } = getVoterContext();
  const id = $props.id();

  let modal = $state<Modal>();
  /** The content is there only while the popup is, and as it closes. */
  let isMounted = $state(false);
  let closing: ReturnType<typeof setTimeout> | undefined;
  /** Those bookmarked before the popup was opened, never listed. */
  let before = $state.raw(new Set<string>());
  let last = $state<string>();
  let filtered = $state.raw<Array<MaybeWrappedEntityVariant>>([]);


  const nominationOf = (item: MaybeWrappedEntityVariant) => unwrapEntity(item).nomination!;
  const all = $derived((bed.matches[electionId][type as 'candidate'] as Array<MaybeWrappedEntityVariant>).toSorted(compareMaybeWrappedEntities('en') as never));
  const rows = $derived(
    isMounted ? all.filter((item) => (bed.knobs.added === 'stay' ? !before.has(nominationOf(item).id) : !bookmarks.isBookmarked(nominationOf(item)))) : []
  );
  const plural = $derived(t(`common.${type}.plural` as never));

  export async function open(): Promise<void> {
    clearTimeout(closing);
    before = new Set(all.map(nominationOf).filter(bookmarks.isBookmarked).map((nomination) => nomination.id));
    last = undefined;
    isMounted = true;
    modal?.openModal();
    // Not in the search field, which would open a phone's keyboard over the list. `autofocusId` refuses what is not in the Tab order.
    await tick();
    document.getElementById(`${id}-status`)?.focus();
  }

  /** The dialog gives the focus back to the button that opened it, unless there was no one left to add and the button went. */
  function close(): void {
    closing = setTimeout(() => (isMounted = false), 300);
    if (document.activeElement?.matches('body, [data-testid=add-dialog] *')) document.querySelector<HTMLElement>('[data-testid=close-comparison], [data-testid=clear]')?.focus();
  }

  function press(event: MouseEvent, item: MaybeWrappedEntityVariant): void {
    const nomination = nominationOf(item);
    const isAdded = !bookmarks.isBookmarked(nomination);
    // The pressed button leaves with its row, so the focus moves to the next one, or to the one before.
    if (bed.knobs.added === 'leave') {
      const row = (event.currentTarget as HTMLElement).closest('li')!;
      const next = (row.nextElementSibling ?? row.previousElementSibling)?.querySelector('button');
      (next ?? document.getElementById(`${id}-status`))?.focus({ preventScroll: true });
    }
    bookmarks.toggle(nomination);
    if (isAdded) onAdd(nomination.id);
    last = `${unwrapEntity(item).entity.name} ${isAdded ? 'added' : 'removed'}.`;
  }
</script>

<Modal
  bind:this={modal}
  title="Add {plural}"
  autofocusId={false}
  boxClass="flex h-[min(85dvh,44rem)] flex-col overflow-hidden sm:max-w-[36rem]"
  data-testid="add-dialog"
  onClose={close}>
  {#if isMounted}
    <p id="{id}-status" tabindex="-1" role="status" class="-mt-md mb-md text-center outline-none" data-testid="add-status">
      {#if last}{last}{#if comparing !== undefined}{' '}Comparing {comparing} {comparing === 1 ? t(`common.${type}.singular` as never) : plural}.{/if}{:else}They are also added to your bookmarks.{/if}
    </p>
    <EntityListControls entities={rows} onUpdate={(output) => (filtered = output)} class="[&_.input]:w-full [&_.input]:max-w-none" />
    <ul role="list" class="-mx-12 my-0 min-h-0 grow list-none overflow-y-auto p-0" data-testid="add-list">
      {#each filtered as item (nominationOf(item).id)}
        {@const isAdded = bookmarks.isBookmarked(nominationOf(item))}
        <li
          class="hover:bg-base-300 border-base-300 relative flex items-center gap-8 border-b ps-12 pe-4 last:border-b-0"
          out:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}
          data-testid="add-row">
          <EntityCard entity={item} headerOnly action={false} class="min-w-0 grow bg-transparent! px-0! py-6! [&_header]:gap-y-0! [&_header]:content-center" />
          <button
            type="button"
            class="text-primary focus-visible:after:outline-base-content size-touch flex shrink-0 cursor-pointer items-center justify-center outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2"
            aria-label="Add {unwrapEntity(item).entity.name}"
            aria-pressed={bed.knobs.added === 'stay' ? isAdded : undefined}
            data-testid="add-one"
            onclick={(event) => press(event, item)}><Icon name={isAdded ? 'check' : 'add'} /></button>
        </li>
      {/each}
      {#if !rows.length}<li class="text-secondary p-lg text-center">All {plural} are in your bookmarks.</li>{/if}
    </ul>
    <Button variant="main" text="Done" class="mt-md max-w-sm shrink-0 self-center" data-testid="add-done" onclick={() => modal?.closeModal()} />
  {/if}
</Modal>
