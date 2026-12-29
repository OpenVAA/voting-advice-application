<!--@component

# Admin question category

One question category's form: its names, description, type and scope. A save stays on the page and says the category was saved: above Save category, where it can be dismissed, and from a live region outside the remounting form. The form is remounted with every new version of the category, so after a save or a reload it shows the category as stored, and focus is on Save category after a save. Back to questions and Cancel leave without saving.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { CategoryForm } from '#lib/admin/questions/components/index.ts';
  import { categoryTitle } from '#lib/admin/questions/labels.ts';
  import { scopeChoicesOf } from '#lib/admin/questions/scopeChoices.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CategoryFormActionResult } from '#lib/admin/questions/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CategoryFormActionResult } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** The elections and constituencies the scope is chosen from, the root layout's; null when they could not be read. */
  const scopeChoices = $derived(scopeChoicesOf(data.electionData, data.constituencyData));

  const categoryName = $derived(
    data.category ? categoryTitle(data.category, ctx.locale, t) : t('adminApp.questions.category.untitled')
  );

  /** The outcome of the last save, made anew for every reply. */
  const status = $derived(
    form?.type === 'saved'
      ? { message: t('adminApp.questions.category.saved', { category: categoryName }), key: form }
      : undefined
  );

  const announcer = createLiveAnnouncer();
  $effect(() => {
    const message = status?.message ?? '';
    untrack(() => announcer.announce(message));
  });
</script>

{#snippet scopeFailed()}
  <StatusBanner
    mode="alert"
    tone="error"
    message={t('adminApp.questions.scopeFailed')}
    data-testid="admin-questions-scope-failed" />
{/snippet}

<AdminPage title={t('adminApp.questions.category.editTitle', { category: categoryName })}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={getRoute.current('AdminAppQuestions')}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.questions.category.back')}
      data-testid="admin-question-category-back" />
    <div
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="admin-question-category-announcer">
      {announcer.message}
    </div>
    {#if !scopeChoices}
      {@render scopeFailed()}
    {:else if data.category}
      {#key data.category.updated_at}
        <CategoryForm
          mode="edit"
          category={data.category}
          answerTotal={data.answerTotal}
          elections={scopeChoices.elections}
          constituencies={scopeChoices.constituencies}
          {form}
          {status} />
      {/key}
    {/if}
  </div>
</AdminPage>
