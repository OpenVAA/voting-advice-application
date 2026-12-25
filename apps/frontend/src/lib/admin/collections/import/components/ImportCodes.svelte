<!--@component

# Import codes

The registration codes that an import made: a spreadsheet of them is downloaded once the import is saved, and a button downloads it again. The codes are stored nowhere else, so an alert says that they are gone once the dialog closes.

### Properties

- `description`: the import, whose `codes` texts word the warning and the button.
- `codes`: the codes, each with the external id it is for.
- `plan`: the plan that was imported.
- `projectName`: the project's name.

### Usage

```tsx
<ImportCodes {description} codes={session.codes} plan={session.plan} projectName={session.projectName} />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { downloadCodesFile } from '../codesFile';
  import type { ImportCodesProps } from './ImportCodes.type';

  let { description, codes, plan, projectName }: ImportCodesProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const texts = $derived(description.texts.codes);

  let failed = $state(false);

  onMount(download);

  async function download(): Promise<void> {
    if (!texts) return;
    failed = false;
    const names = new Map(
      plan.rows.map(({ kind, externalId, names }) => [
        `${kind}:${externalId}`,
        translate(names.file ?? names.stored ?? null, ctx.locale)
      ])
    );
    failed = !(await downloadCodesFile(
      t,
      projectName,
      codes.map(({ type, external_id, code }) => [names.get(`${type}:${external_id}`) ?? '', external_id, code])
    ));
  }
</script>

{#if texts}
  <StatusBanner
    mode="alert"
    tone="warning"
    message={failed ? t(texts.failed) : t(texts.warning, { count: codes.length })}
    data-testid="admin-import-codes">
    <Button
      type="button"
      icon="download"
      iconPos="left"
      class="w-auto self-start"
      text={t(texts.download)}
      onclick={download}
      data-testid="admin-import-codes-download" />
  </StatusBanner>
{/if}
