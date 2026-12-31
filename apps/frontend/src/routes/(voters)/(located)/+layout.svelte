<!--@component

# Located section main layout

Provides the data used by the located – i.e. those requiring the elections and constituencies to be selected – parts of voter app to the `dataRoot`, which are loaded by `+layout.ts`.

Asks the server to count the visit, which it does once for a browser. When the project has had all the visits it may have, shows a page saying so in place of the content.

Displays a warning if the selected constituency does not have nominations in all of the selected elections.

### Settings

- `header.showHelp`: Whether the help button is shown in the header.
- `header.showFeedback`: Whether the feedback button is shown in the header.

### Tracking events

- `maintenance_shown`: with the reason `full`, when the visit is not let in.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { isValidResult } from '#lib/api/utils/isValidResult.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { recolorForTheme } from '#lib/utils/color/ensureColors.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { admitVoterSession } from '#lib/utils/voterSession.ts';
  import { browser } from '$app/env';
  import { goto } from '$app/navigation';
  import type { Snippet } from 'svelte';
  import type { DPDataType } from '#lib/api/base/dataTypes.ts';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  // Keep context ref for reactive getter access (destructuring captures static values)
  const voterCtx = getVoterContext();
  const { getRoute, t, track } = voterCtx;

  /**
   * Maximum time to wait for the `voterCtx.nominationsAvailable` value to settle after providing data to the `dataRoot`. The reactive chain through multiple `$derived` levels may need several microtasks to propagate.
   */
  const NOMINATIONS_SETTLE_TIMEOUT = 3000;

  type NominationStatus = 'all' | 'none' | 'some';

  let error = $state<Error | undefined>(undefined);
  let modalRef: Modal | undefined = $state();
  let ready = $state(false);
  let hasNominations = $state<NominationStatus>('none');
  /** Whether the project takes no more visits. */
  let full = $state(false);
  const admission = browser
    ? admitVoterSession().then((admitted) => {
        if (admitted) return;
        full = true;
        track('maintenance_shown', { reason: 'full' });
      })
    : undefined;
  // Suppress modal re-open for the same nomination state.
  //
  // The `$effect` below tracks `data.questionData` / `data.nominationData`, which are STREAMED Promises returned by `+layout.ts`. Their identity changes on every load (including sub-route navigation within `(located)` — `/questions` → `/questions/__first__`, etc.), so the effect re-fires and `updateAsync` runs again with the same underlying election + constituency selection. Without this guard, `modalRef?.openModal()` would be called on every re-fire, instantly reopening the modal a user had just dismissed.
  //
  // The key combines the resolved nomination-status and the election+constituency ids that produced it; if any of those change (voter picked a different constituency, etc.) the modal correctly re-shows because the key no longer matches.
  let modalShownForKey = $state<string | null>(null);

  $effect(() => {
    // Read data synchronously to register as dependency
    const questionData = data.questionData;
    const nominationData = data.nominationData;
    // Reset state
    error = undefined;
    ready = false;
    Promise.all([questionData, nominationData, admission]).then(async ([questions, nominations]) => {
      const updateError = await updateAsync([questions, nominations]);
      error = updateError;
    });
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
    ready = true;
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

{#if full}
  <MainContent title={t('dynamic.voterAppFull.title')}>
    {#snippet hero()}
      <figure role="presentation">
        <HeroEmoji emoji={t('dynamic.maintenance.heroEmoji')} />
      </figure>
    {/snippet}

    <p class="text-center" lang={overrideLang('dynamic.voterAppFull.content')} data-testid="voter-app-full">
      {t('dynamic.voterAppFull.content')}
    </p>
    <ContactSupport action="form" variant="normal" class="mt-lg" />
  </MainContent>
{:else if error}
  <ErrorMessage class="bg-base-300" />
{:else if !ready}
  <Loading />
{:else}
  {@render children?.()}
{/if}

{#if hasNominations !== 'all' && !full}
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
