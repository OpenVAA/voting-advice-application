<!--@component

# Import dialog

The dialog that imports categories and questions from a file, one step at a time: choose a file, the server check, the preview of the changes, and the saved result.

- Each step starts with a heading that takes focus when the step is entered; the first step focuses the file field instead, and Check file keeps focus while the check runs, announced by a live status that is rendered from the start and takes no room while empty.
- A file the browser refuses, or one that cannot be read item by item, is the file field's error, and focus returns to the field.
- A clean file is checked by the server at once and previewed with its results; a file with parse errors is previewed at once, the server check waiting for them to be fixed. A check that failed to run says so, and Check file runs it again; a check refused for want of permission, or because stored rows cannot be read in the file format, says why and offers no retry.
- The preview offers Choose another file, which returns to the first step with no file chosen.
- Import changes is disabled with a visible reason, shown in the actions above it, while the file has errors, would change nothing, or needs the confirmation of the answered questions' changes.
- The dialog is as tall as its content; with a long file the preview's rows give up height first, so the actions stay in view.
- A commit is one request. A stale plan shows a warning and a refused one an error, both with Check the file again, which rebuilds the preview from the same file; a commit refused for want of permission has no recheck.
- The result step lists what was saved, with a single Close.
- The dialog holds open while a file is read, checked or committed. Closing it before the commit writes nothing.
- The dialog never navigates, so no View Transition runs while it is open.

### Properties

- `postAction`: posts a form action of the questions page.
- `locales`: the project's locales, default first.
- `defaultLocale`: the project's default locale.
- Any valid attributes of the `AdminDialog`, `data-testid` included.

### Callbacks

- `onImported`: called with the saved import's counts as soon as the commit succeeds.

### Events

- `adminQuestions_imported`: sent with the numbers of rows `created` and `updated` when the commit succeeds.

### Bindable functions

- `openModal`: opens the dialog on its first step.

### Usage

```tsx
<ImportDialog
  bind:this={importDialog}
  {postAction}
  locales={projectLocales()}
  defaultLocale={getDefaultLocale()}
  onImported={refreshList}
  data-testid="admin-import-dialog" />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import ImportPreview from './ImportPreview.svelte';
  import { commitRefusalKey, issueMessage, refusedRowsMessage } from '../importMessages';
  import { createImportSession } from '../importSession.svelte';
  import { IMPORT_ACCEPT, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from '../readImportFile';
  import type { TranslationKey } from '#types/index.ts';
  import type { ImportMessageContext } from '../importMessages';
  import type { ImportResult, ImportStep } from '../importSession.svelte';
  import type { ImportDialogProps } from './ImportDialog.type';

  let { postAction, locales, defaultLocale, onImported, ...restProps }: ImportDialogProps = $props();

  // `t` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, track } = ctx;
  const uid = $props.id();

  const FILE_ID = `${uid}-file`;
  const HEADING_ID = `${uid}-step`;
  const REASON_ID = `${uid}-commit-reason`;
  const localeNames = $derived(projectLocaleNames(ctx.locale));

  const STEP_KEYS: Readonly<Record<ImportStep, TranslationKey>> = {
    choose: 'adminApp.import.import.steps.choose',
    checking: 'adminApp.import.import.steps.checking',
    preview: 'adminApp.import.import.steps.preview',
    result: 'adminApp.import.import.steps.done'
  };

  const RESULT_LINES: ReadonlyArray<[keyof ImportResult, TranslationKey]> = [
    ['created', 'adminApp.import.result.created'],
    ['updated', 'adminApp.import.result.updated'],
    ['autoCategories', 'adminApp.import.result.autoCategories'],
    ['drafts', 'adminApp.import.result.drafts']
  ];

  const session = createImportSession({
    postAction: (action, fields) => postAction(action, fields),
    get locales() {
      return locales;
    },
    get defaultLocale() {
      return defaultLocale;
    },
    onImported: (result) => {
      track('adminQuestions_imported', { created: result.created, updated: result.updated });
      onImported?.(result);
    }
  });

  let dialog: AdminDialog | undefined = $state();
  let isOpen = $state(false);
  let chosenFile: File | undefined;
  let previousStep: ImportStep = 'choose';

  const messageContext: ImportMessageContext = $derived({ t, locale: ctx.locale, localeNames });

  const fileError = $derived.by(() => {
    const error = session.fileError;
    if (!error) return undefined;
    if (error.type === 'refused') return t(error.key, error.params);
    return error.issues.map((issue) => issueMessage(issue, messageContext)).join(' ');
  });

  const checkRefusalText = $derived.by(() => {
    const refusal = session.checkRefusal;
    switch (refusal?.kind) {
      case 'refusedRows':
        return refusedRowsMessage(refusal.items, messageContext);
      case 'forbidden':
        return t(commitRefusalKey('forbidden'));
      case 'failed':
        return t('adminApp.import.import.checkFailed');
      default:
        return '';
    }
  });

  const commitReasonText = $derived.by(() => {
    const reason = session.commitReason;
    switch (reason?.kind) {
      case 'errors':
        return t('adminApp.import.commit.reasonErrors', { count: reason.count });
      case 'nothing':
        return t('adminApp.import.commit.reasonNothing');
      case 'confirm':
        return t('adminApp.import.commit.reasonConfirm');
      default:
        return '';
    }
  });

  const categoryNames = $derived.by(() => {
    const names: Record<string, string> = {};
    for (const { item } of session.stored?.categories ?? [])
      names[item.external_id] = translate(item.name ?? null, ctx.locale).trim() || item.external_id;
    for (const row of session.plan?.rows ?? []) {
      if (row.kind === 'question') continue;
      const name = translate(row.names.file ?? null, ctx.locale).trim();
      if (name) names[row.externalId] = name;
    }
    return names;
  });

  $effect(() => {
    const step = session.step;
    untrack(() => {
      const from = previousStep;
      previousStep = step;
      if (from === step || !isOpen) return;
      if (from === 'choose' && step === 'checking') return;
      requestAnimationFrame(() => {
        if (step === 'choose') focusFile();
        else document.getElementById(HEADING_ID)?.focus({ preventScroll: true });
      });
    });
  });

  /** Open the dialog on its first step. */
  export function openModal(): void {
    session.reset();
    chosenFile = undefined;
    dialog?.openModal();
  }

  function closeModal(): void {
    dialog?.closeModal();
  }

  function handleClose(): void {
    session.reset();
    chosenFile = undefined;
  }

  function focusFile(): void {
    document.getElementById(FILE_ID)?.focus({ preventScroll: true });
  }

  function handleFile(event: Event): void {
    chosenFile = (event.currentTarget as HTMLInputElement).files?.[0];
  }

  /** Read the chosen file, or check it again after a failed check; a refused file sends focus back to the field, and a refused check, which hides Check file, to the step heading. */
  async function check(): Promise<void> {
    if (session.pending) return;
    await session.choose(chosenFile);
    if (session.fileError) requestAnimationFrame(focusFile);
    else if (session.checkRefusal && session.checkRefusal.kind !== 'failed')
      requestAnimationFrame(() => document.getElementById(HEADING_ID)?.focus({ preventScroll: true }));
  }

  /** Back to the first step with no file chosen. */
  function chooseAnother(): void {
    session.reset();
    chosenFile = undefined;
  }
</script>

<!-- bind: keep — dialog is a $state single ref; bind:isOpen against AdminDialog.isOpen = $bindable(false) -->
<AdminDialog
  bind:this={dialog}
  bind:isOpen
  {...restProps}
  title={t('adminApp.import.import.title')}
  boxClass="sm:max-w-5xl"
  autofocusId={FILE_ID}
  pending={session.pending}
  onClose={handleClose}>
  <h3 id={HEADING_ID} class="text-md" tabindex="-1">{t(STEP_KEYS[session.step])}</h3>
  <StatusBanner
    mode="live"
    tone="info"
    message={session.step === 'checking' && !session.checkRefusal ? t('adminApp.import.import.checking') : ''}
    class="[&:not(:has(*))]:absolute"
    data-testid="admin-import-checking" />

  {#if session.step === 'choose'}
    <p>{t('adminApp.import.import.intro')}</p>
    <FormField
      type="file"
      id={FILE_ID}
      label={t('adminApp.import.import.file.label')}
      hint={t('adminApp.import.import.file.hint', {
        maxMb: MAX_IMPORT_BYTES / 1024 / 1024,
        maxRows: MAX_IMPORT_ROWS
      })}
      required
      accept={IMPORT_ACCEPT.join(',')}
      error={fileError}
      onchange={handleFile}
      data-testid="admin-import-file" />
  {:else if session.step === 'checking'}
    {#if checkRefusalText}
      <StatusBanner mode="alert" tone="error" message={checkRefusalText} data-testid="admin-import-check-refused" />
    {/if}
  {:else if session.step === 'preview' && session.plan && session.read}
    {#if session.banner}
      {@const stale = session.banner.kind === 'stale'}
      <StatusBanner
        mode="alert"
        tone={stale ? 'warning' : 'error'}
        message={session.banner.kind === 'stale'
          ? t(commitRefusalKey('stale'), { count: session.banner.count })
          : t(commitRefusalKey(session.banner.kind))}
        data-testid={stale ? 'admin-import-stale' : 'admin-import-refused'}>
        {#if session.banner.kind !== 'forbidden'}
          <Button
            text={t('adminApp.import.commit.recheck')}
            class="w-auto self-start"
            disabled={session.pending}
            onclick={() => session.recheck()}
            data-testid="admin-import-recheck" />
        {/if}
      </StatusBanner>
    {/if}
    <ImportPreview
      plan={session.plan}
      read={session.read}
      confirmed={session.confirmed}
      onConfirm={(checked) => session.setConfirmed(checked)}
      serverCheckPending={session.serverCheckPending}
      {categoryNames} />
  {:else if session.step === 'result' && session.result}
    {@const result = session.result}
    <StatusBanner
      mode="live"
      tone="success"
      message={t('adminApp.import.result.done')}
      data-testid="admin-import-result">
      <ul class="ps-lg list-disc">
        {#each RESULT_LINES as [key, messageKey] (key)}
          {#if result[key] > 0}
            <li>{t(messageKey, { count: result[key] })}</li>
          {/if}
        {/each}
      </ul>
    </StatusBanner>
  {/if}

  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      {#if session.step === 'choose' || session.step === 'checking'}
        {#if session.checkRefusal?.kind !== 'forbidden' && session.checkRefusal?.kind !== 'refusedRows'}
          <Button
            variant="main"
            text={t('adminApp.import.import.check')}
            loading={session.pending}
            onclick={check}
            data-testid="admin-import-check" />
        {/if}
      {:else if session.step === 'preview'}
        {#if commitReasonText}
          <p id={REASON_ID} class="small-info mb-sm text-center">{commitReasonText}</p>
        {/if}
        <Button
          variant="main"
          text={t('adminApp.import.import.commit')}
          loading={session.pending}
          disabled={!!commitReasonText}
          disabledReasonId={commitReasonText ? REASON_ID : undefined}
          onclick={() => session.commit()}
          data-testid="admin-import-commit" />
        <Button
          type="button"
          text={t('adminApp.import.import.chooseAnother')}
          disabled={session.pending}
          onclick={chooseAnother}
          data-testid="admin-import-choose-another" />
      {:else}
        <Button variant="main" text={t('common.close')} onclick={closeModal} data-testid="admin-import-close" />
      {/if}
      {#if session.step !== 'result'}
        <Button
          type="button"
          text={t('common.cancel')}
          disabled={session.pending}
          onclick={closeModal}
          data-testid="admin-import-cancel" />
      {/if}
    </div>
  {/snippet}
</AdminDialog>
