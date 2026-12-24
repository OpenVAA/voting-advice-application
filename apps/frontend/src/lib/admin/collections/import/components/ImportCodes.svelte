<!--@component

# Import codes

The registration codes that an import made: a spreadsheet of them is downloaded once the import is saved, and a button downloads it again. The codes are stored nowhere else, so the text says that they are gone once the dialog closes.

### Properties

- `codes`: the codes, each with the external id it is for.
- `plan`: the plan that was imported.
- `projectName`: the project's name.

### Usage

```tsx
<ImportCodes codes={session.codes} plan={session.plan} projectName={session.projectName} />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { downloadBlob, exportFileName } from '../writeExportFile';
  import { writeXlsxBlob } from '../xlsx';
  import type { ImportCodesProps } from './ImportCodes.type';

  let { codes, plan, projectName }: ImportCodesProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  let failed = $state(false);

  onMount(download);

  async function download(): Promise<void> {
    failed = false;
    const names = new Map(
      plan.rows.map(({ kind, externalId, names }) => [
        `${kind}:${externalId}`,
        translate(names.file ?? names.stored ?? null, ctx.locale)
      ])
    );
    const header = [
      t('adminApp.contestants.columns.name'),
      t('adminApp.contestants.columns.externalId'),
      t('adminApp.contestants.invitation.kinds.code')
    ];
    const rows = codes.map(({ type, external_id, code }) => [
      names.get(`${type}:${external_id}`) ?? '',
      external_id,
      code
    ]);
    try {
      downloadBlob(
        await writeXlsxBlob(header, rows),
        exportFileName(projectName, 'registration-codes', 'xlsx', new Date())
      );
    } catch {
      failed = true;
    }
  }
</script>

<StatusBanner
  mode="live"
  tone="warning"
  message={failed
    ? t('adminApp.entities.transfer.codes.failed')
    : t('adminApp.entities.transfer.codes.warning', { count: codes.length })}
  data-testid="admin-import-codes">
  <Button
    type="button"
    icon="download"
    iconPos="left"
    class="w-auto self-start"
    text={t('adminApp.entities.transfer.codes.download')}
    onclick={download}
    data-testid="admin-import-codes-download" />
</StatusBanner>
