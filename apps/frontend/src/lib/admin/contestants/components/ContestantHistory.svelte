<!--@component

# Contestant history

The administrator actions recorded on a contestant, newest first: what was done, to which fields, when and by whom.

### Properties

- `history`: the audit entries, newest first.
- `entityType`: the type of the entity the entries were recorded on, which some action labels name. Default: `'organization'`.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ContestantHistory history={summary.history} />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { isCanonicalUuid } from '#lib/utils/uuid.ts';
  import { FIELD_KEYS, historyActionKey } from '../labels';
  import type { ContestantHistoryProps } from './ContestantHistory.type';

  type ContestantHistoryEntry = ContestantHistoryProps['history'][number];

  let { history, entityType = 'organization', ...restProps }: ContestantHistoryProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  function actionLabel({ action, fields }: ContestantHistoryEntry): string {
    const key = historyActionKey(action, entityType, fields);
    return key ? t(key) : action;
  }

  /** The changed fields in words. A link's kind is part of its action's label. An entry on a nomination names it by its id, which says nothing to a reader and is left out. */
  function fieldLabels({ action, fields }: ContestantHistoryEntry): string {
    if (action === 'link.send' || action === 'link.copy') return '';
    return fields
      .filter((field) => !isCanonicalUuid(field))
      .map((field) => (Object.hasOwn(FIELD_KEYS, field) ? t(FIELD_KEYS[field]) : field))
      .join(', ');
  }
</script>

<div {...concatClass(restProps, '')}>
  {#if history.length === 0}
    <p data-testid="admin-contestant-no-history">{t('adminApp.contestants.summary.noHistory')}</p>
  {:else}
    <ol class="gap-sm flex flex-col">
      {#each history as entry, index (index)}
        {@const changed = fieldLabels(entry)}
        <li data-testid="admin-contestant-history-entry" data-action={entry.action}>
          <span class="font-bold" data-testid="admin-contestant-history-action">{actionLabel(entry)}</span>
          {#if changed}
            · <span>{t('adminApp.contestants.history.changedFields', { fields: changed })}</span>
          {/if}
          · <time datetime={entry.created_at}>{new Date(entry.created_at).toLocaleString(ctx.locale)}</time>
          ·
          <span data-testid="admin-contestant-history-actor"
            >{entry.actor_email
              ? t('adminApp.contestants.history.actor', { actor: entry.actor_email })
              : t('adminApp.contestants.history.unknownActor')}</span>
        </li>
      {/each}
    </ol>
  {/if}
</div>
