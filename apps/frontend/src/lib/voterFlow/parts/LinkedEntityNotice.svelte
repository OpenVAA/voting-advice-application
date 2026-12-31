<!--@component
Tells the voter that the candidate or party an address names is not nominated in their selection, and offers the constituency where it is. Over a picker, it offers that constituency as the choice.

### Properties

- `notice`: Which of the view controller's notices to show.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getVoterFlow } from '../voterFlow.svelte';
  import type { NominationPlace } from '#lib/api/base/dataTypes.ts';
  import type { NoticeId } from '../controller';

  let { notice }: { notice: NoticeId } = $props();

  const voterCtx = getVoterContext();
  const { t } = voterCtx;
  const flow = getVoterFlow();

  /** The most places offered as buttons. */
  const MAX_PLACES = 3;

  let modalRef: Modal | undefined = $state();
  onMount(() => modalRef?.openModal());

  const name = $derived(flow.linked?.name ?? t('results.linkedEntity.fallbackName'));
  const places = $derived(
    (flow.linked?.places ?? []).slice(0, MAX_PLACES).map((place) => ({ ...place, name: placeName(place) }))
  );
  const allPlaces = $derived(places.map((p) => p.name).join(t('common.multipleAnswerSeparator')));
  const current = $derived(
    voterCtx.selectedConstituencies.map((c) => c.name).join(t('common.multipleAnswerSeparator'))
  );

  function placeName({ constituencyId }: NominationPlace): string {
    try {
      return voterCtx.dataRoot.getConstituency(constituencyId).name;
    } catch {
      return '';
    }
  }

  /** Choose the place. Elections the voter chose stay chosen, with the place's own added. */
  async function choose({ electionId, constituencyId }: NominationPlace): Promise<void> {
    const elections = voterCtx.chosenSelection.electionId;
    modalRef?.closeModal();
    await flow.commands.chooseSelection({
      constituencyId: [constituencyId],
      ...(elections && { electionId: [...new Set([...elections, electionId])] })
    });
  }

  /** Close the notice and, in the results, the details that cannot be shown. */
  function leave(): void {
    modalRef?.closeModal();
    flow.dismissNotice();
    if (notice !== 'linkedEntitySuggestsSelection') flow.commands.goTo({ to: { view: 'results' } });
  }

  const TEXTS = {
    linkedEntityElsewhere: { title: 'results.linkedEntity.elsewhereTitle', content: 'results.linkedEntity.elsewhere' },
    linkedEntityMissing: { title: 'results.linkedEntity.missingTitle', content: 'results.linkedEntity.missing' },
    linkedEntitySuggestsSelection: {
      title: 'results.linkedEntity.suggestTitle',
      content: 'results.linkedEntity.suggest'
    }
  } as const;
</script>

<Modal
  bind:this={modalRef}
  title={t(TEXTS[notice].title)}
  icon="info"
  onClose={flow.dismissNotice}
  data-testid="voter-linked-entity-notice">
  <p class="my-0 text-center">{t(TEXTS[notice].content, { name, current, place: allPlaces })}</p>
  {#snippet actions()}
    <div class="mx-auto flex w-full max-w-md flex-col items-center">
      {#if notice !== 'linkedEntityMissing'}
        {#each places as place, i (place.nominationId)}
          <Button
            onclick={() => choose(place)}
            variant={i === 0 ? 'main' : 'normal'}
            text={t(
              notice === 'linkedEntityElsewhere' ? 'results.linkedEntity.switchTo' : 'results.linkedEntity.choose',
              { place: place.name }
            )}
            data-testid="voter-linked-entity-choose" />
        {/each}
      {/if}
      <Button
        onclick={leave}
        text={notice === 'linkedEntityElsewhere'
          ? t('results.linkedEntity.stay', { current })
          : notice === 'linkedEntityMissing'
            ? t('results.linkedEntity.backToResults')
            : t('results.linkedEntity.chooseOther')}
        data-testid="voter-linked-entity-leave" />
    </div>
  {/snippet}
</Modal>
