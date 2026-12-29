<!--@component

# Contestant history

The administrator actions recorded on a contestant, newest first: what was done, to which fields, when, by whom and through which connected program.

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

  function actionLabel({ action, details }: ContestantHistoryEntry): string {
    const key = historyActionKey(action, entityType, details);
    return key ? t(key) : action;
  }

  /** Who acted and, when a connected program acted for them, through which one. */
  function actorLabel({ actor_email: actor, program_name: program }: ContestantHistoryEntry): string {
    if (program)
      return actor
        ? t('adminApp.contestants.history.actorThroughProgram', { actor, program })
        : t('adminApp.contestants.history.unknownActorThroughProgram', { program });
    return actor ? t('adminApp.contestants.history.actor', { actor }) : t('adminApp.contestants.history.unknownActor');
  }

  /** The changed fields in words. An entry on a nomination names it by its id, which says nothing to a reader and is left out. */
  function fieldLabels({ fields }: ContestantHistoryEntry): string {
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
          <span data-testid="admin-contestant-history-actor" class="wrap-anywhere">{actorLabel(entry)}</span>
        </li>
      {/each}
    </ol>
  {/if}
</div>
