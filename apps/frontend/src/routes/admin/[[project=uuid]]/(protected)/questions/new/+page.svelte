<!--@component

# Admin new question

The form a new question is created with: its texts in every project locale, its type, choices and answer settings, its category and its scope. The category named in the address is preselected when it is one of the project's. A saved question is created as a draft after every other question of its category, and the page then opens the question's editor, which says it was added. Add question waits until something is entered. Back to questions leaves, asking first while the form has unsaved changes; Cancel beside Add question leaves without saving and without asking.
-->

<script lang="ts">
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { QuestionForm } from '#lib/admin/questions/components/index.ts';
  import { scopeChoicesOf } from '#lib/admin/questions/scopeChoices.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { QuestionFormActionResult } from '#lib/admin/questions/components/index.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { CommandReply } from '#lib/commands/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CommandReply<AdminCommands['createQuestion']> | null } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();

  /** The elections and constituencies the scope is chosen from, the root layout's; null when they could not be read. */
  const scopeChoices = $derived(scopeChoicesOf(data.electionData, data.constituencyData));

  /** The reply as the form takes it. A refusal by the admin gate reads as a lost permission, and one of the payload as a form that could not be read. */
  const editorForm = $derived.by<QuestionFormActionResult | null | undefined>(() => {
    if (form?.type === 'created') return null;
    if (form?.type === 'error') return form.issues ? { type: 'malformed' } : { type: 'refused', reason: 'forbidden' };
    return form;
  });
</script>

{#snippet scopeFailed()}
  <StatusBanner
    mode="alert"
    tone="error"
    message={t('adminApp.questions.scopeFailed')}
    data-testid="admin-questions-scope-failed" />
{/snippet}

<AdminPage title={t('adminApp.questions.editor.newTitle')}>
  <div class="gap-lg flex w-full flex-col">
    <Button
      href={getRoute.current('AdminAppQuestions')}
      icon="previous"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.questions.category.back')}
      data-testid="admin-question-editor-back" />
    {#if scopeChoices}
      <QuestionForm
        mode="new"
        question={null}
        categories={data.categories}
        counts={null}
        initialCategoryId={data.initialCategoryId}
        elections={scopeChoices.elections}
        constituencies={scopeChoices.constituencies}
        form={editorForm} />
    {:else}
      {@render scopeFailed()}
    {/if}
  </div>
</AdminPage>
