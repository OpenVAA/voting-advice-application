<!--@component

# Import row

One row of the question import's preview, as a card in a list.

- The title is the file's name in the UI locale as the project's locales resolve it, else its text in any locale, else the stored name likewise, else the external id, else, for an item the parse refused before its external id was read, its place in the file. A title that is a name is marked with the language it is in.
- The meta line names the row's kind, its external id and where it is in the file: its row in a table file, its item and collection in a JSON file. An updated question adds its category. A category the import creates has no place in the file.
- Each error has a warning icon and a visually hidden "Error:" prefix, each notice an info icon and a visually hidden "Notice:" prefix, so neither is told by colour alone.
- A row whose changes alter what a question's stored answers mean shows the answer counts and those changes, worded as the question editor's confirmation words them.
- A created or updated row shows its changes in a table.
- The compact variant shows the title and the meta line only, without the card.

### Properties

- `row`: the plan row.
- `compact`: whether to show the title and the meta line only. @default false
- `categoryName`: the display name of an updated question's category; by default its external id.
- Any valid attributes of an `<li>` element.

### Usage

```tsx
<ul>
  <ImportRow row={plan.rows[0]} categoryName="Economy" />
</ul>
```
-->

<script lang="ts">
  import { SemanticChanges } from '#lib/admin/questions/components/index.ts';
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { normalizeLocalizedName } from '#lib/utils/localizedText.ts';
  import ImportChangeTable from './ImportChangeTable.svelte';
  import { issueMessage, noticeMessage, sourceLocation } from '../importMessages';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { ImportMessageContext } from '../importMessages';
  import type { ImportPlanRowKind } from '../importPlan.type';
  import type { ImportRowProps } from './ImportRow.type';

  let { row, compact = false, categoryName, ...restProps }: ImportRowProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const localeNames = $derived(projectLocaleNames(ctx.locale));

  const SEPARATOR = ' · ';

  const KIND_KEYS: Readonly<Record<ImportPlanRowKind, TranslationKey>> = {
    question: 'adminApp.import.row.kindQuestion',
    category: 'adminApp.import.row.kindCategory',
    autoCategory: 'adminApp.import.row.kindAutoCategory'
  };

  const itemKind = $derived(row.kind === 'question' ? 'question' : 'category');

  const messageContext: ImportMessageContext = $derived({
    t,
    locale: ctx.locale,
    localeNames,
    kind: itemKind
  });

  const location = $derived(row.source ? sourceLocation(row.source, itemKind, messageContext) : undefined);

  /** The row's title; `lang` names its language when it is a localized name. */
  type Title = { text: string; lang?: string };

  /**
   * A name in the UI locale as `translate` resolves it among the project's locales, else its text in any locale: a file may name a row only in a locale the project does not serve.
   * @param name - The localized name.
   * @returns The name's text and the locale it is in, or `undefined` when no locale has text.
   */
  function nameText(name: LocalizedString | undefined): Title | undefined {
    const names = normalizeLocalizedName(name);
    if (!names) return undefined;
    const text = translate(names, ctx.locale) || Object.values(names)[0];
    const lang = names[ctx.locale] === text ? ctx.locale : Object.keys(names).find((locale) => names[locale] === text);
    return { text, lang };
  }

  const title: Title = $derived(
    nameText(row.names.file) ??
      nameText(row.names.stored) ?? { text: row.externalId || location || t(KIND_KEYS[row.kind]) }
  );

  const meta = $derived.by(() => {
    const kind = t(KIND_KEYS[row.kind]);
    const base =
      location === undefined
        ? [kind, row.externalId].join(SEPARATOR)
        : row.externalId
          ? t('adminApp.import.row.meta', { kind, externalId: row.externalId, location })
          : [kind, location].join(SEPARATOR);
    const category = categoryName ?? row.categoryExternalId;
    if (row.kind !== 'question' || row.outcome !== 'update' || !category) return base;
    return [base, t('adminApp.import.row.inCategory', { category })].join(SEPARATOR);
  });

  const changesMode = $derived(row.outcome === 'create' ? 'create' : row.outcome === 'update' ? 'update' : undefined);
</script>

{#if compact}
  <li
    {...concatClass(restProps, 'gap-x-sm flex flex-wrap items-baseline')}
    data-testid="admin-import-row"
    data-external-id={row.externalId}
    data-kind={row.kind}>
    <h5 lang={title.lang} class="font-bold">{title.text}</h5>
    <p class="small-info">{meta}</p>
  </li>
{:else}
  <li
    {...concatClass(restProps, 'rounded-box border border-base-300 p-md gap-sm flex flex-col')}
    data-testid="admin-import-row"
    data-external-id={row.externalId}
    data-kind={row.kind}>
    <h5 lang={title.lang} class="font-bold">{title.text}</h5>
    <p class="small-info">{meta}</p>
    {#if row.issues.length}
      <ul class="gap-xs flex flex-col">
        {#each row.issues as issue, index (index)}
          <li class="gap-xs flex items-start" data-testid="admin-import-error">
            <Icon name="warning" size="sm" class="text-error" aria-hidden="true" />
            <span
              ><span class="sr-only">{t('adminApp.import.issue.errorPrefix')}</span>
              {issueMessage(issue, messageContext)}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if row.notices.length}
      <ul class="gap-xs flex flex-col">
        {#each row.notices as notice, index (index)}
          <li class="small-info gap-xs flex items-start" data-testid="admin-import-notice">
            <Icon name="info" size="sm" class="text-secondary" aria-hidden="true" />
            <span
              ><span class="sr-only">{t('adminApp.import.issue.noticePrefix')}</span>
              {noticeMessage(notice, messageContext)}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if row.confirm}
      <SemanticChanges changes={row.confirm.changes} counts={row.confirm.counts} data-testid="admin-import-semantic" />
    {/if}
    {#if changesMode && row.changes.length}
      <ImportChangeTable changes={row.changes} mode={changesMode} name={title.text} kind={itemKind} />
    {/if}
  </li>
{/if}
