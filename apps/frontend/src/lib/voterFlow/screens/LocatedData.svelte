<!--@component

# The data of the selection

Loads the questions and nominations of the chosen elections and constituencies into the `dataRoot` and tells the view controller when they are there. It also asks the server to count the visit, which it does once for a browser, and tells the controller whether the project took it.

Shows a warning if the selected constituency does not have nominations in all of the selected elections.

### Tracking events

- `maintenance_shown`: with the reason `full`, when the visit is not let in.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { createDataProvider } from '#lib/api/dataProvider.ts';
  import { isValidResult } from '#lib/api/utils/isValidResult.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { recolorForTheme } from '#lib/utils/color/ensureColors.ts';
  import { projectOfLoad } from '#lib/utils/loadProject.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { admitVoterSession } from '#lib/utils/voterSession.ts';
  import { browser } from '$app/env';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getVoterFlow } from '../voterFlow.svelte';
  import type { DPDataType } from '#lib/api/base/dataTypes.ts';

  // Keep context ref for reactive getter access (destructuring captures static values)
  const voterCtx = getVoterContext();
  const { getRoute, t, track } = voterCtx;
  const flow = getVoterFlow();

  /**
   * Maximum time to wait for the `voterCtx.nominationsAvailable` value to settle after providing data to the `dataRoot`. The reactive chain through multiple `$derived` levels may need several microtasks to propagate.
   */
  const NOMINATIONS_SETTLE_TIMEOUT = 3000;

  type NominationStatus = 'all' | 'none' | 'some';

  let modalRef: Modal | undefined = $state();
  let hasNominations = $state<NominationStatus>('none');
  const admission = browser
    ? admitVoterSession().then((admitted) => {
        flow.visit = admitted ? 'admitted' : 'full';
        if (!admitted) track('maintenance_shown', { reason: 'full' });
      })
    : undefined;
  /** The nomination state and selection the warning was last opened for, so that it is not opened again for the same ones. */
  let modalShownForKey = $state<string | null>(null);

  // The data is read again only when the ids of the selection change, not on a navigation that keeps them.
  $effect(() => {
    const key = flow.selectionKey;
    const [electionId, constituencyId] = JSON.parse(key) as [Array<string>?, Array<string>?];
    if (!browser || !electionId || !constituencyId) return;
    let stale = false;
    untrack(() => {
      if (flow.loaded?.key === key && !flow.loaded.failed) return;
      const { supabaseClient, projectId } = page.data;
      const provider = createDataProvider({ fetch, client: supabaseClient, projectId: projectOfLoad(projectId) });
      const locale = getLocale();
      Promise.all([
        provider.getQuestionData({ electionId, locale }).catch((e) => e),
        provider.getNominationData({ electionId, constituencyId, locale }).catch((e) => e),
        admission
      ]).then(async ([questions, nominations]) => {
        if (stale) return;
        const failed = await updateAsync([questions, nominations]);
        if (!stale) flow.loaded = { key, failed: !!failed };
      });
    });
    return () => (stale = true);
  });

  /**
   * Handle the update inside a function so that we don't track dataRoot, which would result in an infinite loop.
   * @returns `Error` if the data is invalid, `undefined` otherwise.
   */
  async function updateAsync([questionData, nominationData]: [
    DPDataType['questions'] | Error,
    DPDataType['nominations'] | Error
  ]): Promise<Error | undefined> {
    if (!isValidResult(questionData, { allowEmpty: true })) return new Error('Error loading question data');
    if (!isValidResult(nominationData, { allowEmpty: true })) return new Error('Error loading nomination data');
    // `dataRoot` is read HERE rather than through a module-level `$derived` alias. The accessor is identity-stable, so an alias returns the same reference on every `#version` bump and Svelte skips downstream notification — any property later read through it goes stale on cold entry (the `dataRoot` carve-out of the Context Destructuring Rule in CLAUDE.md). This function is invoked from a `.then` callback, outside the effect's tracking scope, which is exactly what the doc comment above wants, so a plain local read is both safe and equivalent.
    const dataRoot = voterCtx.dataRoot;
    // Colours are adjusted for contrast on the project's own backgrounds
    const theme = voterCtx.appCustomization.current.theme;
    dataRoot.update(() => {
      dataRoot.provideQuestionData({ ...questionData, categories: recolorForTheme(questionData.categories, theme) });
      dataRoot.provideEntityData(recolorForTheme(nominationData.entities, theme));
      dataRoot.provideNominationData(nominationData.nominations);
    });
    // Wait for the reactive chain (VoterContext.selectedElections + nominationsAvailable, both $derived/$effect over dataRoot + URL params) to propagate before reading nomination status. A sync read would race the $effect that recomputes selectedElections — without the wait, matches[activeElectionId] would still be undefined when the layout first paints, locking the results page in a "Loading…" state until the user manually navigated. The voter specs under `tests/tests/specs/voter/` are where a sync read surfaces.
    const nomStatus = await awaitNominationsSettled();
    hasNominations = nomStatus;
    // Compose the dataset key from the current nomination status + the selection that produced it. Open the modal only when this key differs from the one we last opened the modal for — see the `modalShownForKey` doc-comment above for the reopen-race motivation.
    const key = JSON.stringify({
      nomStatus,
      e: voterCtx.selectedElections.map((el) => el.id).sort(),
      c: voterCtx.selectedConstituencies.map((co) => co.id).sort()
    });
    if (nomStatus !== 'all' && modalShownForKey !== key) {
      modalShownForKey = key;
      modalRef?.openModal();
    }
    return undefined;
  }

  /**
   * Wait for the `voterCtx.nominationsAvailable` reactive value to settle by polling inside an $effect instead of using store `.subscribe()`. Resolves immediately if nominations are already available, otherwise waits for the reactive chain to propagate with a safety timeout.
   */
  function awaitNominationsSettled(): Promise<NominationStatus> {
    return new Promise((resolve) => {
      let resolved = false;
      let debounceTimer: ReturnType<typeof setTimeout>;

      function done(status: NominationStatus) {
        if (resolved) return;
        resolved = true;
        clearTimeout(debounceTimer);
        clearTimeout(safetyTimer);
        cleanupEffect?.();
        resolve(status);
      }

      const safetyTimer = setTimeout(
        () => done(checkNominations(untrack(() => voterCtx.nominationsAvailable))),
        NOMINATIONS_SETTLE_TIMEOUT
      );

      // Use $effect.root to create a detached reactive scope we can clean up
      const cleanupEffect = $effect.root(() => {
        $effect(() => {
          const value = voterCtx.nominationsAvailable;
          const status = checkNominations(value);
          if (status === 'all') {
            // All nominations confirmed — defer to next microtask so cleanup is assigned
            queueMicrotask(() => done(status));
          } else {
            // Not all nominations yet — debounce to let the chain settle, then resolve with whatever the final status is
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => done(checkNominations(untrack(() => voterCtx.nominationsAvailable))), 100);
          }
        });
      });
    });
  }

  function checkNominations(available: Record<string, boolean>): NominationStatus {
    const values = Object.values(available);
    if (!values.length) return 'none';
    if (values.every(Boolean)) return 'all';
    if (values.some(Boolean)) return 'some';
    return 'none';
  }
</script>

{#if hasNominations !== 'all' && flow.visit !== 'full'}
  <Modal
    title={hasNominations === 'none'
      ? t('results.missingNominations.noNominations.title')
      : t('results.missingNominations.someNominations.title')}
    closeOnBackdropClick={false}
    bind:this={modalRef}
    data-testid="voter-missing-nominations-modal">
    <p>
      {@html sanitizeHtml(
        hasNominations === 'none'
          ? t('results.missingNominations.noNominations.content')
          : t('results.missingNominations.someNominations.content')
      )}
    </p>
    {#if hasNominations === 'some'}
      <div class="gap-md mx-auto flex w-max flex-col items-start">
        {#each voterCtx.selectedElections as election}
          {@const available = voterCtx.nominationsAvailable[election.id]}
          <div class="gap-sm flex flex-row items-center font-bold {available ? 'text-success' : 'text-warning'}">
            <Icon name={available ? 'check' : 'close'} />
            <span>{election.name}</span>
            {#if !available}
              <span class="text-secondary font-normal"
                >({t('results.missingNominations.noNominationsForElection')})</span>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
    {#snippet actions()}
      <div class="mx-auto flex w-full max-w-md flex-col items-center">
        <Button onclick={() => modalRef?.closeModal()} text={t('common.continue')} variant="main" />
        <Button
          onclick={() => {
            goto(getRoute.current('Home'));
            modalRef?.closeModal();
          }}
          text={t('common.returnHome')} />
      </div>
    {/snippet}
  </Modal>
{/if}
