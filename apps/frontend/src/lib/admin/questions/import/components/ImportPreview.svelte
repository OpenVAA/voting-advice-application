<!--@component

# Import preview

The body of the question import's preview: what the file would change, row by row, and the acknowledgement of the answered questions' changes.

- The file line names the file, its format and its size; the file's own notices follow it once.
- The summary band counts what the import would do.
- The rows are in a region of their own that scrolls and takes focus. In a dialog it gives up height first, down to 10rem, so the summary, the acknowledgement and the dialog's actions stay in view; it is never taller than its rows. Its sections come in a fixed order — Errors, Needs confirmation, Create, Update, Unchanged — each shown only when it has rows, the Needs confirmation heading in the error colour with a warning icon; a row is in exactly one of them, in file order. Unchanged is closed by default and its rows are one line each unless they carry notices.
- The acknowledgement checkbox shows only when an answered question's change alters what its answers mean; one tick covers every listed row.

### Properties

- `plan`: the plan to show.
- `read`: the parsed file's name, format and size.
- `defaultLocale`: the project's default locale.
- `acknowledged`: whether the acknowledgement is ticked. @default false
- `serverCheckPending`: whether the server check waits for the errors to be fixed. @default false
- `categoryNames`: the display name of each category by its external id.
- `idPrefix`: the prefix of the ids inside. @default a generated id
- Any valid attributes of a `<div>` element.

### Callbacks

- `onAcknowledge`: called with the acknowledgement's new state when it is ticked or unticked.

### Usage

```tsx
<ImportPreview
  plan={session.plan}
  read={session.read}
  defaultLocale={getDefaultLocale()}
  acknowledged={session.acknowledged}
  onAcknowledge={(checked) => session.setAcknowledged(checked)} />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import ImportRow from './ImportRow.svelte';
  import ImportSummary from './ImportSummary.svelte';
  import { projectLocaleNames } from '../../readinessMessages';
  import { fileLine, noticeMessage } from '../importMessages';
  import type { TranslationKey } from '#types/index.ts';
  import type { ImportMessageContext } from '../importMessages';
  import type { ImportPlanRow } from '../importPlan.type';
  import type { ImportPreviewProps } from './ImportPreview.type';

  const uid = $props.id();

  let {
    plan,
    read,
    defaultLocale,
    acknowledged = false,
    onAcknowledge,
    serverCheckPending = false,
    categoryNames = {},
    idPrefix = uid,
    ...restProps
  }: ImportPreviewProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const localeNames = $derived(projectLocaleNames(ctx.locale));

  /** The region's height with all its rows shown, so that its 10rem floor never makes it taller than they need. */
  let rowsHeight = $state(0);
  let regionOuterHeight = $state(0);
  let regionInnerHeight = $state(0);
  const fullHeight = $derived(rowsHeight + regionOuterHeight - regionInnerHeight);

  /** The sections shown as lists, in their order; Unchanged follows as a closed disclosure. */
  type ListedSection = 'errors' | 'acknowledge' | 'create' | 'update';
  const LISTED: ReadonlyArray<ListedSection> = ['errors', 'acknowledge', 'create', 'update'];
  const INTROS: Partial<Record<ListedSection, TranslationKey>> = {
    errors: 'adminApp.import.sections.errorsIntro',
    acknowledge: 'adminApp.import.sections.acknowledgeIntro'
  };

  const messageContext: ImportMessageContext = $derived({ t, locale: ctx.locale, localeNames });

  const sections = $derived.by(() => {
    const grouped: Record<ListedSection | 'unchanged', Array<ImportPlanRow>> = {
      errors: [],
      acknowledge: [],
      create: [],
      update: [],
      unchanged: []
    };
    for (const row of plan.rows) {
      if (row.outcome === 'error') grouped.errors.push(row);
      else if (row.acknowledge) grouped.acknowledge.push(row);
      else if (row.outcome === 'create') grouped.create.push(row);
      else if (row.outcome === 'update') grouped.update.push(row);
      else grouped.unchanged.push(row);
    }
    return grouped;
  });

  function categoryNameOf(row: ImportPlanRow): string | undefined {
    return row.categoryExternalId ? categoryNames[row.categoryExternalId] : undefined;
  }

  function handleAcknowledge(event: Event): void {
    onAcknowledge?.((event.currentTarget as HTMLInputElement).checked);
  }
</script>

<div {...concatClass(restProps, 'gap-md flex min-h-0 flex-col')}>
  <p class="small-info" data-testid="admin-import-file-line">{fileLine(read, messageContext)}</p>
  {#if plan.fileNotices.length}
    <ul class="gap-xs flex flex-col">
      {#each plan.fileNotices as notice, index (index)}
        <li class="small-info gap-xs flex items-start" data-testid="admin-import-file-notice">
          <Icon name="info" size="sm" class="text-secondary" aria-hidden="true" />
          <span
            ><span class="sr-only">{t('adminApp.import.issue.noticePrefix')}</span>
            {noticeMessage(notice, messageContext)}</span>
        </li>
      {/each}
    </ul>
  {/if}

  <ImportSummary summary={plan.summary} absentCount={plan.absentCount} {serverCheckPending} />

  <!-- svelte-warning: accepted — a region that scrolls must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    role="region"
    aria-labelledby="{idPrefix}-preview-heading"
    tabindex="0"
    class="border-base-300 focus-visible:outline-primary relative min-h-[min(10rem,var(--import-rows-height))] shrink overflow-y-auto border-y focus-visible:outline-2"
    style:--import-rows-height="{fullHeight}px"
    bind:offsetHeight={regionOuterHeight}
    bind:clientHeight={regionInnerHeight}
    data-testid="admin-import-preview">
    <h3 id="{idPrefix}-preview-heading" class="sr-only">{t('adminApp.import.import.previewRegion')}</h3>
    <div class="gap-lg py-md flex flex-col" bind:clientHeight={rowsHeight}>
      {#each LISTED as key (key)}
        {@const rows = sections[key]}
        {#if rows.length}
          <section
            class="gap-sm flex flex-col"
            aria-labelledby="{idPrefix}-section-{key}"
            data-testid="admin-import-section-{key}">
            {#if key === 'acknowledge'}
              <h3 id="{idPrefix}-section-{key}" class="text-md text-error gap-xs flex items-center">
                <Icon name="warning" aria-hidden="true" />
                {t(`adminApp.import.sections.${key}`, { count: rows.length })}
              </h3>
            {:else}
              <h3 id="{idPrefix}-section-{key}" class="text-md">
                {t(`adminApp.import.sections.${key}`, { count: rows.length })}
              </h3>
            {/if}
            {#if INTROS[key]}
              <p class="small-info">{t(INTROS[key])}</p>
            {/if}
            <ul class="gap-md flex flex-col">
              {#each rows as row (row)}
                <ImportRow {row} {defaultLocale} categoryName={categoryNameOf(row)} />
              {/each}
            </ul>
          </section>
        {/if}
      {/each}
      {#if sections.unchanged.length}
        <details data-testid="admin-import-section-unchanged">
          <summary class="min-h-touch flex cursor-pointer items-center font-bold">
            {t('adminApp.import.sections.unchanged', { count: sections.unchanged.length })}
          </summary>
          <ul class="gap-md mt-sm flex flex-col">
            {#each sections.unchanged as row (row)}
              <ImportRow {row} {defaultLocale} compact={row.notices.length === 0} categoryName={categoryNameOf(row)} />
            {/each}
          </ul>
        </details>
      {/if}
    </div>
  </div>

  {#if plan.acknowledgeSet.length}
    <FormField
      type="checkbox"
      id="{idPrefix}-acknowledge"
      label={t('adminApp.import.acknowledge.label', { count: plan.acknowledgeSet.length })}
      hint={t('adminApp.import.acknowledge.hint')}
      checked={acknowledged}
      onchange={handleAcknowledge}
      data-testid="admin-import-acknowledge" />
  {/if}
</div>
