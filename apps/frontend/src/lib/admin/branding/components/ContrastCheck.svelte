<!--@component

# Contrast check

The contrast check of the branding editor's colour form: a summary of the failing pairs, a polite announcement of the failing count, and a table per scheme of every pair of the contrast table, all read from one evaluation made by app-shared `evaluateTheme`. It measures nothing itself.

- The summary says that every pair passes, or lists every failing pair, in table order, by scheme, key names, ratio and required minimum, naming an overridden colour of the pair. While a field of the form is in error it shows the waiting text instead, and the tables keep the last evaluation.
- The live region announces only a change in the failing count, once the count has stayed the same for half a second. It never reads the tables.
- Each table is collapsed under its own toggle. A row is one pair: its name as the row header, a decorative sample of the two colours, the ratio, the minimum and the result as a word, bold when the pair fails, so the result is not told by colour alone.

### Properties

- `evaluation`: the evaluation of the colours being edited, `undefined` while a field is in error.
- `summaryId`: the id of the summary, which describes the form's Save button and takes focus when that button is pressed while blocked.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ContrastCheck {evaluation} summaryId="{uid}-contrast-summary" />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { ContrastFailure, ContrastResult, ContrastSchemeLabel, ThemeEvaluation } from '@openvaa/app-shared';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { ContrastCheckProps } from './ContrastCheck.type';

  let { evaluation, summaryId, ...restProps }: ContrastCheckProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  /** How long the failing count must stay the same before it is announced. */
  const ANNOUNCE_DELAY_MS = 500;

  const SCHEME_KEYS: Record<ContrastSchemeLabel, TranslationKey> = {
    light: 'adminApp.branding.contrast.schemes.light',
    dark: 'adminApp.branding.contrast.schemes.dark',
    'dark (derived)': 'adminApp.branding.contrast.schemes.darkDerived'
  };

  const SHOW_KEYS: Record<ContrastSchemeLabel, TranslationKey> = {
    light: 'adminApp.branding.contrast.showLight',
    dark: 'adminApp.branding.contrast.showDark',
    'dark (derived)': 'adminApp.branding.contrast.showDarkDerived'
  };

  // The tables show the last evaluation while the form waits for a field to be corrected.
  let lastEvaluation: ThemeEvaluation | undefined;
  const tableEvaluation = $derived.by(() => {
    if (evaluation) lastEvaluation = evaluation;
    return lastEvaluation;
  });

  const pairCount = $derived(tableEvaluation?.contrast.light.results.length ?? 0);

  const tables = $derived(
    tableEvaluation
      ? (['light', 'dark'] as const).map((palette) => ({
          palette,
          contrast: tableEvaluation.contrast[palette],
          colors: tableEvaluation.theme[palette]
        }))
      : []
  );

  ////////////////////////////////////////////////////////////////////
  // Formatting
  ////////////////////////////////////////////////////////////////////

  const ratioFormat = $derived(
    new Intl.NumberFormat(ctx.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  );
  const minimumFormat = $derived(new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: 1 }));

  function schemeName(scheme: ContrastSchemeLabel): string {
    return t(SCHEME_KEYS[scheme]);
  }

  function failingPairText(failure: ContrastFailure): string {
    const text = t('adminApp.branding.contrast.failingPair', {
      scheme: schemeName(failure.scheme),
      foreground: failure.foreground,
      background: failure.background,
      ratio: ratioFormat.format(failure.ratio),
      minimum: minimumFormat.format(failure.minimum)
    });
    return failure.override ? `${text} ${t('adminApp.branding.contrast.overridden', { key: failure.override })}` : text;
  }

  function captionOf(scheme: ContrastSchemeLabel, results: ReadonlyArray<ContrastResult>): string {
    const failing = results.filter((result) => !result.passes).length;
    return failing === 0
      ? t('adminApp.branding.contrast.captionPass', { scheme: schemeName(scheme), total: results.length })
      : t('adminApp.branding.contrast.caption', { failing, scheme: schemeName(scheme), total: results.length });
  }

  ////////////////////////////////////////////////////////////////////
  // The announcement of the failing count
  ////////////////////////////////////////////////////////////////////

  const failingCount = $derived(evaluation?.failures.length);
  // The count on mount is the starting point and is not announced.
  let announcedCount = untrack(() => failingCount);
  let announcement = $state('');

  $effect(() => {
    const count = failingCount;
    if (count === undefined) return;
    const timer = setTimeout(() => {
      if (count === announcedCount) return;
      announcedCount = count;
      announcement =
        count === 0
          ? t('adminApp.branding.contrast.announcePass')
          : t('adminApp.branding.contrast.announceFailing', { count });
    }, ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  });

  ////////////////////////////////////////////////////////////////////
  // The table columns
  ////////////////////////////////////////////////////////////////////

  const columns: Array<AdminColumn<ContrastRow>> = $derived([
    { id: 'pair', header: t('adminApp.branding.contrast.columns.pair'), rowHeader: true, cell: pairCell },
    { id: 'sample', header: t('adminApp.branding.contrast.columns.sample'), cell: sampleCell },
    {
      id: 'ratio',
      header: t('adminApp.branding.contrast.columns.ratio'),
      cell: ratioCell,
      cellClass: 'tabular-nums whitespace-nowrap'
    },
    {
      id: 'minimum',
      header: t('adminApp.branding.contrast.columns.minimum'),
      cell: minimumCell,
      cellClass: 'tabular-nums whitespace-nowrap'
    },
    {
      id: 'result',
      header: t('adminApp.branding.contrast.columns.result'),
      cell: resultCell,
      cellClass: 'whitespace-nowrap'
    }
  ]);

  /** A measured pair with the colours of its palette, so its sample can be drawn. */
  type ContrastRow = ContrastResult & { foregroundColor: string; backgroundColor: string };

  function rowsOf(table: (typeof tables)[number]): Array<ContrastRow> {
    return table.contrast.results.map((result) => ({
      ...result,
      foregroundColor: table.colors[result.foreground],
      backgroundColor: table.colors[result.background]
    }));
  }

  /** A pair's key within its scheme: the text and non-text pairs of a colour on `base-100` share their key names. */
  function rowId({ kind, foreground, background }: ContrastFailure): string {
    return `${kind}:${foreground}:${background}`;
  }
</script>

{#snippet pairCell(row: ContrastRow)}{t('adminApp.branding.contrast.pairName', {
    foreground: row.foreground,
    background: row.background
  })}{/snippet}

{#snippet sampleCell(row: ContrastRow)}
  <span
    aria-hidden="true"
    class="flex h-24 w-48 items-center justify-center rounded-md"
    style:background-color={row.backgroundColor}>
    {#if row.kind === 'text'}
      <span class="text-md font-bold" style:color={row.foregroundColor}>{t('adminApp.branding.contrast.sample')}</span>
    {:else}
      <span class="size-16 rounded-full" style:background-color={row.foregroundColor}></span>
    {/if}
  </span>
{/snippet}

{#snippet ratioCell(row: ContrastRow)}{ratioFormat.format(row.ratio)}:1{/snippet}

{#snippet minimumCell(row: ContrastRow)}{minimumFormat.format(row.minimum)}:1{/snippet}

{#snippet resultCell(row: ContrastRow)}
  {#if row.passes}
    <span class="gap-xs inline-flex items-center"><Icon name="check" />{t('adminApp.branding.contrast.pass')}</span>
  {:else}
    <span class="text-error gap-xs inline-flex items-center font-bold"
      ><Icon name="warning" />{t('adminApp.branding.contrast.fail')}</span>
  {/if}
{/snippet}

<div {...concatClass(restProps, 'gap-lg flex flex-col')}>
  <h3 class="text-md font-bold">{t('adminApp.branding.contrast.title')}</h3>

  <div id={summaryId} tabindex="-1" class="focus-visible:outline-primary focus-visible:outline-2">
    {#if !evaluation}
      <p>{t('adminApp.branding.contrast.waiting')}</p>
    {:else if evaluation.failures.length === 0}
      <p class="text-success gap-xs flex items-center">
        <Icon name="check" />{t('adminApp.branding.contrast.allPass', { count: pairCount })}
      </p>
    {:else}
      <div class="bg-warning text-warning-content gap-sm p-md flex flex-col rounded-lg">
        <p class="gap-xs flex items-center">
          <Icon name="warning" />{t('adminApp.branding.contrast.failing', { count: evaluation.failures.length })}
        </p>
        <ul class="ps-lg list-disc">
          {#each evaluation.failures as failure (`${failure.scheme}:${rowId(failure)}`)}
            <li>{failingPairText(failure)}</li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>

  <p role="status" aria-live="polite" class="sr-only">{announcement}</p>

  {#each tables as table (table.palette)}
    <Expander title={t(SHOW_KEYS[table.contrast.scheme])}>
      <p class="font-bold" aria-hidden="true">{captionOf(table.contrast.scheme, table.contrast.results)}</p>
      <AdminTable
        rows={rowsOf(table)}
        {rowId}
        {columns}
        caption={captionOf(table.contrast.scheme, table.contrast.results)}
        regionLabel={t('adminApp.branding.contrast.region', { scheme: schemeName(table.contrast.scheme) })} />
    </Expander>
  {/each}
</div>
