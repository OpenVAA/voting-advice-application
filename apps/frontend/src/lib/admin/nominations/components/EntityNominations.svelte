<!--@component

# Entity nominations

The nominations of an alliance or a faction on its page, added, edited and removed in dialogs, with the message that says what was done.

### Properties

- `data`: what the page's load read of the nominations.
- `type`, `name`, `confirmed`: the entity's type and name, and whether it is confirmed.

### Usage

```tsx
<EntityNominations data={data.nominations} type="alliance" {name} confirmed />
```
-->

<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { NominationsPanel } from '#lib/admin/contestants/components/index.ts';
  import type { EntityNominationsProps } from './EntityNominations.type';

  let { data, type, name, confirmed }: EntityNominationsProps = $props();

  let status = $state.raw({ text: '' });
</script>

<div class="gap-md mt-lg flex flex-col">
  <NominationsPanel
    nominations={data.nominations}
    choices={data.mayEdit ? data.choices : null}
    mayConfirm={data.mayConfirm}
    entityType={type}
    contestantName={name}
    entityConfirmed={confirmed}
    onSaved={(text) => (status = { text })} />
  <StatusBanner tone="success" message={status.text} dismissKey={status} data-testid="admin-nominations-status" />
</div>
