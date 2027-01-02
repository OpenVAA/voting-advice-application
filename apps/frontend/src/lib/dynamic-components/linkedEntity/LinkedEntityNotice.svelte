<!--@component
Tells a voter who opened a link to a candidate or party that their selection does not hold where it is nominated, and offers that selection. At a selection step on the way to the results, it offers the link's constituency as the choice.

Nothing is shown until where the candidate or party is nominated has been read, and nothing for one whose notice the voter closed earlier on the visit.

### Properties

- `entity`: The candidate or party that the address names.
- `at`: Where the voter is: at the `results`, where its details did not open, or at a selection `step` on the way to them.
- `onChosen`: Called when the voter has taken an offered selection, which is then kept for the visit.
- `onLeave`: Called when the voter closes the notice without taking one.
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { linkedNoticeOf, selectionWithPlace } from '#lib/voterFlow/linkedEntity.ts';
  import type { NominationPlace } from '#lib/api/base/dataTypes.ts';
  import type { LinkedEntity, LinkedNotice } from '#lib/voterFlow/linkedEntity.ts';
  import type { LinkedRead } from '#lib/voterFlow/voterFlow.svelte.ts';

  let {
    entity,
    at,
    onChosen,
    onLeave
  }: { entity: LinkedEntity; at: 'results' | 'step'; onChosen?: () => unknown; onLeave?: () => unknown } = $props();

  const voterCtx = getVoterContext();
  const { t } = voterCtx;

  /** The most places offered as buttons. */
  const MAX_PLACES = 3;

  const TEXTS = {
    elsewhere: { title: 'results.linkedEntity.elsewhereTitle', content: 'results.linkedEntity.elsewhere' },
    missing: { title: 'results.linkedEntity.missingTitle', content: 'results.linkedEntity.missing' },
    suggestsSelection: { title: 'results.linkedEntity.suggestTitle', content: 'results.linkedEntity.suggest' }
  } as const;

  let modalRef: Modal | undefined = $state();
  let read = $state.raw<{ key: string } & LinkedRead>();

  const key = $derived(`${entity.type}/${entity.id}`);
  /** The entity whose notice was closed here. The flow remembers it for the rest of the visit. */
  let closedKey = $state<string>();
  const notice = $derived<LinkedNotice | undefined>(
    read?.key === key && closedKey !== key && !voterCtx.flow.linkedNoticeDismissed(entity)
      ? linkedNoticeOf(at, read.places)
      : undefined
  );

  function dismiss(): void {
    voterCtx.flow.dismissLinkedNotice(entity);
    closedKey = key;
  }

  $effect(() => {
    const current = key;
    void voterCtx.flow.readLinked(entity).then((result) => (read = { key: current, ...result }));
  });

  $effect(() => {
    if (notice) modalRef?.openModal();
  });

  const name = $derived(read?.name ?? t('results.linkedEntity.fallbackName'));
  const places = $derived(
    (read?.places ?? [])
      .map((place) => ({ ...place, name: constituencyName(place) }))
      .filter((place) => place.name)
      .slice(0, MAX_PLACES)
  );
  const placeNames = $derived(places.map((place) => place.name).join(t('common.multipleAnswerSeparator')));
  const current = $derived(
    voterCtx.selectedConstituencies.map((c) => c.name).join(t('common.multipleAnswerSeparator'))
  );

  function constituencyName({ constituencyId }: NominationPlace): string {
    try {
      return voterCtx.dataRoot.getConstituency(constituencyId).name;
    } catch {
      return '';
    }
  }

  async function choose(place: NominationPlace): Promise<void> {
    modalRef?.closeModal();
    dismiss();
    voterCtx.chooseSelection(selectionWithPlace(voterCtx.chosenSelection.electionId, place));
    await onChosen?.();
  }

  function leave(): void {
    modalRef?.closeModal();
    dismiss();
    onLeave?.();
  }
</script>

{#if notice}
  <Modal
    bind:this={modalRef}
    title={t(TEXTS[notice].title)}
    icon="info"
    onClose={dismiss}
    data-testid="voter-linked-entity-notice">
    <p class="my-0 text-center">{t(TEXTS[notice].content, { name, current, place: placeNames })}</p>
    {#snippet actions()}
      <div class="mx-auto flex w-full max-w-md flex-col items-center">
        {#if notice !== 'missing'}
          {#each places as place, i (place.nominationId)}
            <Button
              onclick={() => choose(place)}
              variant={i === 0 ? 'main' : 'normal'}
              text={t(notice === 'elsewhere' ? 'results.linkedEntity.switchTo' : 'results.linkedEntity.choose', {
                place: place.name
              })}
              data-testid="voter-linked-entity-choose" />
          {/each}
        {/if}
        <Button
          onclick={leave}
          text={notice === 'elsewhere'
            ? t('results.linkedEntity.stay', { current })
            : notice === 'missing'
              ? t('results.linkedEntity.backToResults')
              : t('results.linkedEntity.chooseOther')}
          data-testid="voter-linked-entity-leave" />
      </div>
    {/snippet}
  </Modal>
{/if}
