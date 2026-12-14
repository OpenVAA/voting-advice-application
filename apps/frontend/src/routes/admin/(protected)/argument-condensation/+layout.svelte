<!--@component

# Argument condensation layout

- Provides data AdminContext:
  - questions
- Adds polling
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import WithPolling from '#lib/admin/components/jobs/WithPolling.svelte';
  import { isValidResult } from '#lib/api/utils/isValidResult.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { recolorForTheme } from '#lib/utils/color/ensureColors.ts';
  import type { Snippet } from 'svelte';
  import type { DPDataType } from '#lib/api/base/dataTypes.ts';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get context
  ////////////////////////////////////////////////////////////////////

  const adminCtx = getAdminContext();
  const { setDataRoot } = adminCtx;

  ////////////////////////////////////////////////////////////////////
  // Provide data
  ////////////////////////////////////////////////////////////////////

  let error = $state<Error | undefined>();
  let ready = $state(false);

  $effect(() => {
    // If data is updated, we want to prevent rendering the children until the promises resolve
    error = undefined;
    ready = false;
    Promise.all([data.questionData]).then((data) => {
      error = update(data);
    });
  });

  $effect(() => {
    if (error) log.error(error.message);
  });

  /**
   * Handle the update inside a function so that we don't track dataRoot, which would result in an infinite loop.
   * The producer write goes through `setDataRoot`, which internalizes `untrack`.
   * @returns `Error` if the data is invalid, `undefined` otherwise.
   */
  function update([questionData]: [DPDataType['questions'] | Error]): Error | undefined {
    if (!isValidResult(questionData, { allowEmpty: true })) return new Error('Error loading question data');
    // Colours are adjusted for contrast on the project's own backgrounds
    const theme = adminCtx.appCustomization.current.theme;
    setDataRoot((dr) =>
      dr.provideQuestionData({ ...questionData, categories: recolorForTheme(questionData.categories, theme) })
    );
    ready = true;
  }
</script>

{#if error}
  <ErrorMessage class="bg-base-300" />
{:else if !ready}
  <Loading />
{:else}
  <WithPolling>
    {@render children?.()}
  </WithPolling>
{/if}
