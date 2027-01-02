<!--@component

# Admin question editor

One question's editor: its texts in every project locale, its type, choices and answer settings, its category and its scope. Opened on a question just created, which `?created=1` says, it says the question was added as a draft and takes the parameter out of the address, so a reload does not say it again. A save stays on the page and says the question was saved, and where it was moved when its category changed; the form is remounted with every new version of the question, so after a save or a reload it shows the question as stored, and focus stays where Save question was, on the button that closes the message. Reload question, offered after a save over a newer version, loads the current version, moves focus to the title and says so. Each outcome is shown above Save question, where it can be dismissed, and announced from a live region outside the remounting form. Back to questions leaves, asking first while the form has unsaved changes; Cancel beside Save question leaves without saving and without asking.
-->

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { QuestionForm } from '#lib/admin/questions/components/index.ts';
  import { categoryTitle, questionTitle } from '#lib/admin/questions/labels.ts';
  import { scopeChoicesOf } from '#lib/admin/questions/scopeChoices.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { QuestionFormActionResult } from '#lib/admin/questions/components/index.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { CommandReply } from '#lib/commands/index.ts';
  import type { PageData } from './$types';

  /** What the last save answered. */
  type Reply = CommandReply<AdminCommands['saveQuestion']> | null;

  let { data, form }: { data: PageData; form: Reply } = $props();

  // `t`, `getRoute` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, track } = ctx;

  /** The elections and constituencies the scope is chosen from, the root layout's; null when they could not be read. */
  const scopeChoices = $derived(scopeChoicesOf(data.electionData, data.constituencyData));

  /** The reply Reload question was pressed under; the reload is announced until another reply replaces it. */
  let reloadedUnder = $state.raw<{ reply: Reply } | null>(null);

  /** The question version the page held when the current reply arrived: recomputed when a new reply arrives, never when only the version changes. */
  const replyArrival = $derived({ reply: form, version: untrack(() => data.question?.updated_at) });

  let formHost = $state<HTMLElement | undefined>();

  /** Whether the page was opened on a question just created. Set after mount, so the always-mounted live region announces it. */
  let created = $state(false);

  onMount(() => {
    const url = new URL(page.url.href);
    if (url.searchParams.get('created') !== '1') return;
    created = true;
    track('adminQuestions_changed', { kind: 'question', action: 'create', count: 1 });
    url.searchParams.delete('created');
    // A task, not a microtask: on a page loaded with the parameter, the router starts only after the first mount.
    setTimeout(() => goto(url, { replace: true, shallow: true, state: page.state }));
  });

  const questionName = $derived(
    data.question ? questionTitle(data.question, ctx.locale, t) : t('adminApp.questions.question.untitled')
  );

  /**
   * The reply as the form takes it. A refusal by the admin gate reads as a lost permission, and one of the payload as a form that could not be read. A `changed` reply speaks of the version the page held when it arrived: a save that lands refreshes the page's data before its own reply replaces the `changed` one, and the form remounted on the saved version must not take the older refusal for a new conflict.
   */
  const editorForm = $derived.by<QuestionFormActionResult | null | undefined>(() => {
    const version = data.question?.updated_at;
    if (form?.type === 'error') return form.issues ? { type: 'malformed' } : { type: 'refused', reason: 'forbidden' };
    if (form?.type === 'changed' && replyArrival.version !== version) return null;
    return form;
  });

  // A save that lands remounts the form before its reply arrives, so focus is given to what stands in the place of Save question once the reply is shown.
  $effect(() => {
    if (form?.type !== 'saved') return;
    tick().then(() => formHost?.querySelector<HTMLElement>('form [data-form-save]')?.focus());
  });

  const outcome = $derived.by(() => {
    if (reloadedUnder && reloadedUnder.reply === form) return t('adminApp.questions.editor.reloaded');
    if (!form && created) return t('adminApp.questions.editor.created', { question: questionName });
    if (form?.type !== 'saved') return '';
    const saved = [
      t('adminApp.questions.editor.saved', { question: questionName }),
      ...(form.sharedCount ? [t('adminApp.questions.editor.savedShared', { count: form.sharedCount })] : [])
    ].join(' ');
    if (!form.movedTo) return saved;
    const target = data.categories.find(({ id }) => id === form.movedTo);
    const category = target ? categoryTitle(target, ctx.locale, t) : t('adminApp.questions.category.untitled');
    return `${saved} ${t('adminApp.questions.editor.movedCategory', { category })}`;
  });

  /** The outcome as it is shown, made anew for every reply. */
  const status = $derived(outcome ? { message: outcome, key: form ?? reloadedUnder ?? created } : undefined);

  const announcer = createLiveAnnouncer();
  $effect(() => {
    const message = status?.message ?? '';
    untrack(() => announcer.announce(message));
  });

  async function announceReload(): Promise<void> {
    reloadedUnder = { reply: form };
    await tick();
    document.querySelector<HTMLElement>('h1')?.focus();
  }
</script>

{#snippet scopeFailed()}
  <StatusBanner
    mode="alert"
    tone="error"
    message={t('adminApp.questions.scopeFailed')}
    data-testid="admin-questions-scope-failed" />
{/snippet}

<AdminPage
  title={t('adminApp.questions.editor.editTitle', { question: questionName })}
  back={{
    href: getRoute.current('AdminAppQuestions'),
    label: t('adminApp.questions.category.back'),
    testId: 'admin-question-editor-back'
  }}>
  <div class="gap-lg flex w-full flex-col">
    <div
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="admin-question-editor-announcer">
      {announcer.message}
    </div>
    <!-- bind: keep — formHost is a $state single ref; the place of Save question is found in it to return focus after a save -->
    <div bind:this={formHost}>
      {#if !scopeChoices}
        {@render scopeFailed()}
      {:else if data.question}
        {#key data.question.updated_at}
          <QuestionForm
            mode="edit"
            question={data.question}
            categories={data.categories}
            counts={data.counts}
            scaleQuestions={data.scaleQuestions}
            initialCategoryId={null}
            elections={scopeChoices.elections}
            constituencies={scopeChoices.constituencies}
            form={editorForm}
            onreload={announceReload}
            {status} />
        {/key}
      {/if}
    </div>
  </div>
</AdminPage>
