<!--@component

# Import preview

The body of an import's preview: what the file would change, row by row, and the confirmation of the changes that need one.

- The file line names the file, its format and its size; the file's own notices follow it once.
- The summary band counts what the import would do.
- The rows are in a region of their own that scrolls and takes focus. In a dialog it gives up height first, down to 10rem, so the summary, the confirmation and the dialog's actions stay in view; it is never taller than its rows. Its sections come in a fixed order — Errors, Needs confirmation, Create, Update, Unchanged — each shown only when it has rows, the Needs confirmation heading in the error colour with a warning icon; a row is in exactly one of them, in file order. Unchanged is an expander, closed by default unless one of its rows leaves out stored links, and its rows are one line each unless they carry notices.
- When the file leaves out stored links, a checkbox lets the admin remove them; unticked, they are kept. The rows say which links they are.
- The confirmation checkbox shows only when a row needs confirmation; one tick covers every listed row.

### Properties

- `plan`: the plan to show.
- `read`: the parsed file's name, format and size.
- `confirmed`: whether the confirmation is ticked. @default false
- `removeLinks`: whether the links the file leaves out are removed. @default false
- `serverCheckPending`: whether the server check waits for the errors to be fixed. @default false
- `referenceNames`: the display names of the rows the plan's rows refer to, by external id.
- `description`: the import.
- Any valid attributes of a `<div>` element.

### Callbacks

- `onConfirm`: called with the confirmation's new state when it is ticked or unticked.
- `onRemoveLinks`: called with the choice's new state when it is ticked or unticked.

### Usage

```tsx
<ImportPreview
  {description}
  plan={session.plan}
  read={session.read}
  confirmed={session.confirmed}
  onConfirm={(checked) => session.setConfirmed(checked)}
  removeLinks={session.removeLinks}
  onRemoveLinks={(checked) => session.setRemoveLinks(checked)} />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { Expander } from '#lib/components/expander/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import ImportRow from './ImportRow.svelte';
  import ImportSummary from './ImportSummary.svelte';
  import { fileLine, noticeMessage } from '../importMessages';
  import type { TranslationKey } from '#types/index.ts';
  import type { ImportMessageContext } from '../importMessages';
  import type { ImportPlanRow } from '../importPlan.type';
  import type { ImportPreviewProps } from './ImportPreview.type';

  let {
    plan,
    read,
    confirmed = false,
    onConfirm,
    removeLinks = false,
    onRemoveLinks,
    serverCheckPending = false,
    referenceNames = {},
    description,
    ...restProps
  }: ImportPreviewProps = $props();

  const uid = $props.id();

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
  type ListedSection = 'errors' | 'confirm' | 'create' | 'update';
  const LISTED: ReadonlyArray<ListedSection> = ['errors', 'confirm', 'create', 'update'];
  const intros: Partial<Record<ListedSection, TranslationKey>> = $derived({
    errors: 'adminApp.import.sections.errorsIntro',
    confirm: description.texts.confirm?.intro
  });

  const messageContext: ImportMessageContext = $derived({ t, locale: ctx.locale, localeNames, description });

  const sections = $derived.by(() => {
    const grouped: Record<ListedSection | 'unchanged', Array<ImportPlanRow>> = {
      errors: [],
      confirm: [],
      create: [],
      update: [],
      unchanged: []
    };
    for (const row of plan.rows) {
      if (row.outcome === 'error') grouped.errors.push(row);
      else if (row.confirm) grouped.confirm.push(row);
      else if (row.outcome === 'create') grouped.create.push(row);
      else if (row.outcome === 'update') grouped.update.push(row);
      else grouped.unchanged.push(row);
    }
    return grouped;
  });

  const unchangedLeavesOutLinks = $derived(
    sections.unchanged.some(({ notices }) => notices.some(({ code }) => code === 'linksKept'))
  );

  function referenceNameOf(row: ImportPlanRow): string | undefined {
    const reference = description.rowReference?.of(row);
    return reference ? referenceNames[reference] : undefined;
  }

  function handleRemoveLinks(event: Event): void {
    onRemoveLinks?.((event.currentTarget as HTMLInputElement).checked);
  }

  function handleConfirm(event: Event): void {
    onConfirm?.((event.currentTarget as HTMLInputElement).checked);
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

  <ImportSummary
    texts={description.texts}
    summary={plan.summary}
    absentCount={plan.absentCount}
    leftOutLinks={plan.leftOutLinks}
    {serverCheckPending} />

  <!-- svelte-warning: accepted — a region that scrolls must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    role="region"
    aria-label={t('adminApp.import.import.previewRegion')}
    tabindex="0"
    class="border-base-300 focus-visible:outline-primary relative min-h-[min(10rem,var(--import-rows-height))] shrink overflow-y-auto border-y focus-visible:outline-2"
    style:--import-rows-height="{fullHeight}px"
    bind:offsetHeight={regionOuterHeight}
    bind:clientHeight={regionInnerHeight}
    data-testid="admin-import-preview">
    <div class="gap-lg py-md flex flex-col" bind:clientHeight={rowsHeight}>
      {#each LISTED as key (key)}
        {@const rows = sections[key]}
        {@const intro = intros[key]}
        {#if rows.length}
          <section
            class="gap-sm flex flex-col"
            aria-labelledby="{uid}-section-{key}"
            data-testid="admin-import-section-{key}">
            {#if key === 'confirm'}
              <h4 id="{uid}-section-{key}" class="text-md text-error gap-xs flex items-center">
                <Icon name="warning" aria-hidden="true" />
                {t(`adminApp.import.sections.${key}`, { count: rows.length })}
              </h4>
            {:else}
              <h4 id="{uid}-section-{key}" class="text-md">
                {t(`adminApp.import.sections.${key}`, { count: rows.length })}
              </h4>
            {/if}
            {#if intro}
              <p class="small-info">{t(intro)}</p>
            {/if}
            <ul class="gap-md flex flex-col">
              {#each rows as row (row)}
                <ImportRow {row} referenceName={referenceNameOf(row)} {description} />
              {/each}
            </ul>
          </section>
        {/if}
      {/each}
      {#if sections.unchanged.length}
        <Expander
          title={t('adminApp.import.sections.unchanged', { count: sections.unchanged.length })}
          titleClass="min-h-touch font-bold"
          defaultExpanded={unchangedLeavesOutLinks}
          data-testid="admin-import-section-unchanged">
          <ul class="gap-md flex flex-col">
            {#each sections.unchanged as row (row)}
              <ImportRow {row} compact={row.notices.length === 0} referenceName={referenceNameOf(row)} {description} />
            {/each}
          </ul>
        </Expander>
      {/if}
    </div>
  </div>

  {#if plan.leftOutLinks > 0}
    <FormField
      type="checkbox"
      id="{uid}-remove-links"
      label={t('adminApp.import.links.remove', { count: plan.leftOutLinks })}
      hint={t('adminApp.import.links.removeHint')}
      checked={removeLinks}
      onchange={handleRemoveLinks}
      data-testid="admin-import-remove-links" />
  {/if}
  {#if plan.confirmSet.length && description.texts.confirm}
    <FormField
      type="checkbox"
      id="{uid}-confirm"
      label={t(description.texts.confirm.label, { count: plan.confirmSet.length })}
      hint={t(description.texts.confirm.hint)}
      checked={confirmed}
      onchange={handleConfirm}
      data-testid="admin-import-confirm" />
  {/if}
</div>
