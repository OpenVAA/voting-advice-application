<!--@component

# Entity nominations

The nominations of an alliance or a faction on its page, added, edited and removed in dialogs, with the message that says what was done.

### Properties

- `data`: what the page's load read of the nominations.
- `collection`, `row`: the entity's collection and its stored row, which give its type, its name and whether it is confirmed.

### Usage

```tsx
<EntityNominations data={data.nominations} collection={ALLIANCES} row={data.row} />
```
-->

<script lang="ts">
  import { rowName } from '#lib/admin/collections/cellText.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { NominationsPanel } from '#lib/admin/contestants/components/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { EntityNominationsProps } from './EntityNominations.type';

  let { data, collection, row }: EntityNominationsProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  let status = $state.raw({ text: '' });
</script>

<div class="gap-md mt-lg flex flex-col">
  {#if data.mayEdit && data.nominations && !data.choices}
    <StatusBanner
      mode="alert"
      tone="error"
      message={t('adminApp.nominations.choicesFailed')}
      data-testid="admin-nomination-choices-failed" />
  {/if}
  <NominationsPanel
    nominations={data.nominations}
    choices={data.mayEdit ? data.choices : null}
    mayConfirm={data.mayConfirm}
    entityType={collection.entity!.type}
    entityId={row.id}
    contestantName={rowName(collection, row, { t, locale: ctx.locale, names: {} })}
    entityConfirmed={row.confirmed === true}
    onSaved={(text) => (status = { text })} />
  <StatusBanner tone="success" message={status.text} dismissKey={status} data-testid="admin-nominations-status" />
</div>
