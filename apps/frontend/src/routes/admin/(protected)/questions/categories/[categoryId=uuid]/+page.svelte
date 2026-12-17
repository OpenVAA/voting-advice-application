<!--@component

# Admin question category

One question category's form: its names, description, type and scope. A save stays on the page and says the category was saved; the form is remounted with every new version of the category, so after a save or a reload it shows the category as stored. Back to questions leaves without saving.
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { CategoryForm } from '#lib/admin/questions/components/index.ts';
  import { displayName } from '#lib/admin/questions/labels.ts';
  import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const DEFAULT_LOCALE = projectLocales()[0];

  const categoryName = $derived(
    (data.category && displayName(data.category.name, ctx.locale, DEFAULT_LOCALE)) ||
      t('adminApp.questions.category.untitled')
  );
</script>

<AdminPage title={t('adminApp.questions.category.editTitle', { category: categoryName })}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={getRoute.current('AdminAppQuestions')}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.questions.category.back')}
      data-testid="admin-question-category-back" />
    <StatusBanner
      mode="live"
      tone="success"
      message={form?.type === 'saved' ? t('adminApp.questions.category.saved', { category: categoryName }) : ''}
      dismissKey={form}
      data-testid="admin-question-category-status" />
    {#if data.category}
      {#key data.category.updated_at}
        <CategoryForm
          mode="edit"
          category={data.category}
          answerTotal={data.answerTotal}
          elections={data.elections}
          constituencies={data.constituencies}
          {form} />
      {/key}
    {/if}
  </div>
</AdminPage>
