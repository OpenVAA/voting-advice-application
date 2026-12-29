<!--@component

# Admin new question category

The form a new question category is created with. A saved category is created as a draft after every other category, and the page then returns to the question list, which says it was added. Back to questions and Cancel leave without saving.
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { CategoryForm } from '#lib/admin/questions/components/index.ts';
  import { scopeChoicesOf } from '#lib/admin/questions/scopeChoices.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CategoryFormActionResult } from '#lib/admin/questions/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CategoryFormActionResult } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();

  /** The elections and constituencies the scope is chosen from, the root layout's; null when they could not be read. */
  const scopeChoices = $derived(scopeChoicesOf(data.electionData, data.constituencyData));
</script>

{#snippet scopeFailed()}
  <StatusBanner
    mode="alert"
    tone="error"
    message={t('adminApp.questions.scopeFailed')}
    data-testid="admin-questions-scope-failed" />
{/snippet}

<AdminPage title={t('adminApp.questions.category.newTitle')}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={getRoute.current('AdminAppQuestions')}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.questions.category.back')}
      data-testid="admin-question-category-back" />
    {#if scopeChoices}
      <CategoryForm mode="new" elections={scopeChoices.elections} constituencies={scopeChoices.constituencies} {form} />
    {:else}
      {@render scopeFailed()}
    {/if}
  </div>
</AdminPage>
