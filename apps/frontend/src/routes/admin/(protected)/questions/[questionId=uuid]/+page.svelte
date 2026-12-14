<!--@component

# Admin question editor

One question's editor: its texts in every project locale, its type, choices and answer settings, its category and its scope. A save stays on the page and says the question was saved, and where it was moved when its category changed; the form is remounted with every new version of the question, so after a save or a reload it shows the question as stored, and focus stays on Save question. Reload question, offered after a save over a newer version, loads the current version, moves focus to the title and says so. Back to questions leaves, asking first while the form has unsaved changes.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { QuestionForm } from '#lib/admin/questions/components/index.ts';
  import { displayName } from '#lib/admin/questions/labels.ts';
  import { projectLocales } from '#lib/admin/questions/readinessMessages.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { QuestionFormActionResult } from '#lib/admin/questions/components/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const DEFAULT_LOCALE = projectLocales()[0];

  /** The reply Reload question was pressed under; the reload is announced until another reply replaces it. */
  let reloadedUnder = $state.raw<{ reply: ActionData } | null>(null);

  const questionName = $derived(
    (data.question && displayName(data.question.name, ctx.locale, DEFAULT_LOCALE)) ||
      t('adminApp.questions.question.untitled')
  );

  /** The reply as the form takes it: a refusal by the admin gate reads as a lost permission. */
  const editorForm = $derived<QuestionFormActionResult | null | undefined>(
    form?.type === 'error' ? { type: 'refused', reason: 'forbidden' } : form
  );

  const outcome = $derived.by(() => {
    if (reloadedUnder && reloadedUnder.reply === form) return t('adminApp.questions.editor.reloaded');
    if (form?.type !== 'saved') return '';
    const saved = t('adminApp.questions.editor.saved', { question: questionName });
    if (!form.movedTo) return saved;
    const target = data.categories.find(({ id }) => id === form.movedTo);
    const category =
      (target && displayName(target.name, ctx.locale, DEFAULT_LOCALE)) || t('adminApp.questions.category.untitled');
    return `${saved} ${t('adminApp.questions.editor.movedCategory', { category })}`;
  });

  async function announceReload(): Promise<void> {
    reloadedUnder = { reply: form };
    await tick();
    document.querySelector<HTMLElement>('h1')?.focus();
  }
</script>

<MainContent title={t('adminApp.questions.editor.editTitle', { question: questionName })}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={getRoute.current('AdminAppQuestions')}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.questions.category.back')}
      data-testid="admin-question-editor-back" />
    <StatusBanner mode="live" tone="success" message={outcome} data-testid="admin-question-editor-status" />
    {#if data.question}
      {#key data.question.updated_at}
        <QuestionForm
          mode="edit"
          question={data.question}
          categories={data.categories}
          counts={data.counts}
          initialCategoryId={null}
          elections={data.elections}
          constituencies={data.constituencies}
          form={editorForm}
          onreload={announceReload} />
      {/key}
    {/if}
  </div>
</MainContent>
