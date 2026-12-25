<!--@component

# Import summary

The summary band of an import's preview: what the import would do, counted.

- The counts in a fixed order, zeros included, so a file that changes nothing reads as such: to create, to update, needing confirmation where the import can ask for one, unchanged, with errors, what the description adds, and notices.
- The error count is marked by colour and a warning icon when it is above zero.
- Under the counts, the sentence on the stored rows the file does not name, which the import leaves unchanged; not while the server check is pending, as the stored rows are not read yet.
- When nothing would be created or updated and no row has an error, the sentence that the import would change nothing; it names the links the file leaves out as the only difference when there are any.
- When the server check waits for the errors to be fixed, the sentence saying so.

### Properties

- `texts`: the words of the import.
- `summary`: the plan's counts.
- `absentCount`: the number of stored rows the file does not name.
- `leftOutLinks`: the number of stored links the file leaves out. @default 0
- `serverCheckPending`: whether the server check waits for the errors to be fixed. @default false
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ImportSummary texts={description.texts} summary={plan.summary} absentCount={plan.absentCount} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ImportSummaryProps } from './ImportSummary.type';

  let {
    texts,
    summary,
    absentCount,
    leftOutLinks = 0,
    serverCheckPending = false,
    ...restProps
  }: ImportSummaryProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  /** The counts with their labels. */
  const lines: ReadonlyArray<[string, TranslationKey]> = $derived([
    ['create', 'adminApp.import.summary.create'],
    ['update', 'adminApp.import.summary.update'],
    ...(texts.confirm ? [['confirm', 'adminApp.import.summary.confirm'] as [string, TranslationKey]] : []),
    ['unchanged', 'adminApp.import.summary.unchanged'],
    ['errors', 'adminApp.import.summary.errors'],
    ...Object.entries(texts.summary ?? {}),
    ['notices', 'adminApp.import.summary.notices']
  ]);
  const counts = $derived(summary as Record<string, number>);

  const numberFormat = $derived(new Intl.NumberFormat(ctx.locale));

  const noChanges = $derived(summary.create === 0 && summary.update === 0 && summary.errors === 0);
</script>

<div {...concatClass(restProps, 'gap-sm flex flex-col')}>
  <dl class="rounded-box bg-base-200 p-md gap-sm grid grid-cols-2 sm:grid-cols-4" data-testid="admin-import-summary">
    {#each lines as [key, label] (key)}
      {@const flagged = key === 'errors' && summary.errors > 0}
      <div data-testid="admin-import-summary-{key}">
        <dt class="small-info">{t(label)}</dt>
        <dd class={['font-bold tabular-nums', flagged && 'text-error gap-xs flex items-center']}>
          {#if flagged}
            <Icon name="warning" size="sm" aria-hidden="true" />
          {/if}
          {numberFormat.format(counts[key])}
        </dd>
      </div>
    {/each}
  </dl>
  {#if !serverCheckPending}
    <p class="small-info" data-testid="admin-import-absent">
      {t(texts.sentences.absent, { count: absentCount, total: numberFormat.format(absentCount) })}
    </p>
  {/if}
  {#if serverCheckPending}
    <p class="small-info">{t(texts.sentences.serverCheckPending)}</p>
  {/if}
  {#if noChanges}
    <p class="font-bold" data-testid="admin-import-no-changes">
      {t(leftOutLinks > 0 ? 'adminApp.import.links.nothing' : texts.sentences.noChanges)}
    </p>
  {/if}
</div>
