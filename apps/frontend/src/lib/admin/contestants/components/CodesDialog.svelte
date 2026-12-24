<!--@component

# Codes dialog

The dialog that gives many contestants a registration code each and downloads the codes as one spreadsheet, the only time they can be read.

- The admin chooses what a contestant who can already be reached gets: nothing, or a new code in place of an unused one.
- The codes are made some at a time. When that fails on the way, the codes made so far are downloaded, and another press goes on with the rest; the last file then holds every code.

### Properties

- `type`, `targets`: the contestants and their type.
- `onDone`: called with the sentence that says how many codes were made.

### Bindable functions

- `open`: open the dialog.

### Usage

```tsx
<CodesDialog bind:this={dialog} type="candidate" targets={selected} {onDone} />
```
-->

<script lang="ts">
  import { downloadBlob, exportFileName } from '#lib/admin/collections/import/writeExportFile.ts';
  import { writeXlsxBlob } from '#lib/admin/collections/import/xlsx.ts';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { contestantDisplayName } from '../contestantDisplayName';
  import { CODES_BATCH_SIZE } from '../contestantTargets';
  import { refusalKey } from '../labels';
  import type { CodeOutcome, ExistingInvitationChoice } from '@openvaa/app-shared';
  import type { ContestantTarget } from '../contestantTargets';
  import type { CodesDialogProps } from './CodesDialog.type';

  let { type, targets, onDone }: CodesDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  let dialog = $state<AdminDialog | undefined>();
  let existing = $state<ExistingInvitationChoice>('skip');
  /** The contestants the dialog was opened for, and what each handled one got. */
  let asked = $state.raw<ReadonlyArray<ContestantTarget>>([]);
  let handled = $state.raw<ReadonlyArray<CodeOutcome>>([]);
  let projectName: string | null = null;

  export function open(): void {
    asked = targets;
    handled = [];
    existing = 'skip';
    dialog?.openModal();
  }

  async function make(): Promise<string | void> {
    while (handled.length < asked.length) {
      const batch = asked.slice(handled.length, handled.length + CODES_BATCH_SIZE);
      const result = await postAction('createCodes', {
        entityType: type,
        ids: JSON.stringify(batch.map(({ id }) => id)),
        existing
      });
      if (result?.type !== 'success' || !result.data) {
        if (handled.length === 0) return t(refusalKey(result?.type === 'failure' ? result.data?.reason : undefined));
        await download();
        return t('adminApp.invitations.codes.stopped', { done: handled.length, total: asked.length });
      }
      handled = [...handled, ...(result.data.codes as Array<CodeOutcome>)];
      projectName = result.data.projectName as string | null;
    }
    const made = handled.filter(({ outcome }) => outcome === 'created').length;
    if (made > 0) await download();
    onDone(
      [
        made > 0 ? t('adminApp.invitations.codes.made', { count: made }) : t('adminApp.invitations.codes.none'),
        ...(made < handled.length ? [t('adminApp.invitations.codes.left', { count: handled.length - made })] : [])
      ].join(' ')
    );
  }

  async function download(): Promise<void> {
    const byId = new Map(asked.map((target) => [target.id, target]));
    const rows = handled.flatMap(({ id, code }) => {
      const target = byId.get(id);
      return code !== null && target ? [[nameOf(target), target.external_id ?? '', code]] : [];
    });
    if (rows.length === 0) return;
    const header = [
      t('adminApp.contestants.columns.name'),
      t('adminApp.contestants.columns.externalId'),
      t('adminApp.contestants.invitation.kinds.code')
    ];
    downloadBlob(
      await writeXlsxBlob(header, rows),
      exportFileName(projectName, 'registration-codes', 'xlsx', new Date())
    );
  }

  function nameOf({ first_name, last_name, name, short_name }: ContestantTarget): string {
    return contestantDisplayName(
      type,
      { firstName: first_name, lastName: last_name, name, shortName: short_name },
      ctx.locale,
      t('adminApp.contestants.noName')
    );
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
