<!--@component

# Codes dialog

The dialog that gives many contestants a registration code each and downloads the codes as one spreadsheet, the only time they can be read.

- The admin chooses what a contestant with an unused code gets: nothing, or a new code in its place.
- The codes are made some at a time. When that fails on the way, the codes made so far are downloaded, and another press goes on with the rest, also after the dialog was closed and opened again for the same contestants; the last file then holds every code.
- A file that could not be made is written again by another press.

### Properties

- `type`, `ids`: the contestants and their type.
- `onDone`: called with the sentence that says how many codes were made.

### Tracking events

- `adminContestants_codesCreated`: sent with the `entityType` and the number of codes `created` when a run that made any is finished.

### Bindable functions

- `open`: open the dialog.

### Usage

```tsx
<CodesDialog bind:this={dialog} type="candidate" ids={selected} {onDone} />
```
-->

<script lang="ts">
  import { downloadCodesFile } from '#lib/admin/collections/import/codesFile.ts';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { contestantRowName } from '../contestantDisplayName';
  import { CODES_BATCH_SIZE, selectionKey } from '../contestantTargets';
  import { actionProblem } from '../labels';
  import type { ContestantNameRow, ExistingInvitationChoice, InvitationCodeOutcome } from '@openvaa/app-shared';
  import type { CodesDialogProps } from './CodesDialog.type';

  let { type, ids, onDone }: CodesDialogProps = $props();

  // `t` and `track` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, track } = ctx;

  const NO_NAMES = { first_name: null, last_name: null, name: null, short_name: null };

  let dialog = $state<AdminDialog | undefined>();
  let existing = $state<ExistingInvitationChoice>('skip');
  /** The contestants of the run, what each handled one got, and what names those. */
  let asked = $state.raw<ReadonlyArray<string>>([]);
  let handled = $state.raw<ReadonlyArray<InvitationCodeOutcome>>([]);
  const named = new Map<string, ContestantNameRow>();
  let projectName: string | null = null;
  /** The {@link selectionKey} of the run under way or stopped before its end. */
  let unfinished: string | null = null;

  export function open(): void {
    if (unfinished !== selectionKey(type, ids)) {
      unfinished = null;
      asked = ids;
      handled = [];
      named.clear();
      existing = 'skip';
    }
    dialog?.openModal();
  }

  async function make(): Promise<string | void> {
    unfinished = selectionKey(type, asked);
    while (handled.length < asked.length) {
      const batch = asked.slice(handled.length, handled.length + CODES_BATCH_SIZE);
      const result = await postAction('createCodes', {
        entityType: type,
        ids: JSON.stringify(batch),
        existing
      });
      if (result?.type !== 'success' || !result.data) {
        if (handled.length === 0) return t(actionProblem(result));
        if (!(await download())) return t('adminApp.entities.transfer.codes.failed');
        return t('adminApp.invitations.codes.stopped', { done: handled.length, total: asked.length });
      }
      handled = [...handled, ...(result.data.codes as Array<InvitationCodeOutcome>)];
      for (const row of result.data.contestants as Array<ContestantNameRow>) named.set(row.id, row);
      projectName = result.data.projectName as string | null;
    }
    const made = handled.filter(({ outcome }) => outcome === 'created').length;
    if (!(await download())) return t('adminApp.entities.transfer.codes.failed');
    unfinished = null;
    if (made > 0) track('adminContestants_codesCreated', { entityType: type, created: made });
    onDone(
      [
        made > 0 ? t('adminApp.invitations.codes.made', { count: made }) : t('adminApp.invitations.codes.none'),
        ...(made < handled.length ? [t('adminApp.invitations.codes.left', { count: handled.length - made })] : [])
      ].join(' ')
    );
  }

  /** Download the codes made so far, if any. False when the file could not be made. */
  async function download(): Promise<boolean> {
    const rows = handled.flatMap(({ id, code }): Array<[string, string, string]> => {
      if (code === null) return [];
      const row = named.get(id);
      const name = contestantRowName(type, row ?? NO_NAMES, ctx.locale, t('adminApp.contestants.noName'));
      return [[name, row?.external_id ?? id, code]];
    });
    return rows.length === 0 || downloadCodesFile(t, projectName, rows);
  }
</script>

<!-- bind: keep — dialog is a $state single ref; read in open() -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.invitations.codes.title')}
  confirmLabel={t('adminApp.invitations.codes.confirm')}
  onConfirm={make}
  confirmTestId="admin-codes-confirm"
  data-testid="admin-codes-dialog">
  <div class="gap-md flex flex-col">
    <p>{t('adminApp.invitations.codes.body', { count: asked.length })}</p>
    <FormField
      type="select"
      label={t('adminApp.invitations.codes.existing')}
      bind:value={existing}
      disabled={handled.length > 0}
      data-testid="admin-codes-existing">
      <option value="skip">{t('adminApp.invitations.codes.skip')}</option>
      <option value="replace">{t('adminApp.invitations.codes.replace')}</option>
    </FormField>
    <p class="font-bold" data-testid="admin-codes-warning">{t('adminApp.invitations.codes.warning')}</p>
    <p role="status" data-testid="admin-codes-progress">
      {#if handled.length > 0}
        {t('adminApp.invitations.codes.progress', { done: handled.length, total: asked.length })}
      {/if}
    </p>
  </div>
</AdminDialog>
