<!--@component

# Nomination dialog

The dialog in which an administrator adds a nomination to an entity or edits one. A refused save stays open and says why; after one over a nomination that has changed, the page's data is read again.

### Properties

- `choices`: what can be chosen.
- `entity`: the nominated entity's type and id.
- `mayConfirm`: whether the caller may confirm nominations.
- `onSaved`: called with the sentence that says the nomination was saved.

### Bindable functions

- `open`: open the dialog, for the stored nomination given or for a new one.

### Usage

```tsx
<NominationDialog bind:this={dialog} {choices} entity={{ type: 'alliance', id }} mayConfirm {onSaved} />
```
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { parentName } from '#lib/admin/contestants/nominationParent.ts';
  import { refusalReason } from '#lib/admin/utils/actionRefusal.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import NominationFields from './NominationFields.svelte';
  import { nominationRefusalKey } from '../labels';
  import { draftOf, missingFields, nominationInput } from '../nominationDraft';
  import type { NominationPanelElement } from '@openvaa/app-shared';
  import type { NominationDraftField } from '../nominationDraft';
  import type { NominationDialogProps } from './NominationDialog.type';

  let { choices, entity, mayConfirm, onSaved }: NominationDialogProps = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

  const uid = $props.id();

  let dialog = $state<AdminDialog | undefined>();
  let stored = $state.raw<NominationPanelElement | undefined>();
  let draft = $state.raw(draftOf());
  let missing = $state<Array<NominationDraftField>>([]);

  /** Whether a save takes the stored nomination's confirmation away. */
  const loseConfirmation = $derived(!mayConfirm && stored?.confirmed === true);

  const SAVED_KEYS = {
    saved: { alone: 'adminApp.nominations.saved', withParents: 'adminApp.nominations.savedWithParents' },
    unconfirmed: {
      alone: 'adminApp.nominations.savedUnconfirmed',
      withParents: 'adminApp.nominations.savedUnconfirmedWithParents'
    }
  } as const;

  export function open(nomination?: NominationPanelElement): void {
    stored = nomination;
    draft = draftOf(nomination);
    missing = [];
    dialog?.openModal();
  }

  async function save(): Promise<string | void> {
    missing = missingFields(draft, choices, entity.type);
    if (missing.length > 0) {
      document.getElementById(`${uid}-${missing[0]}`)?.focus();
      return t(`adminApp.nominations.errors.${missing[0]}`);
    }
    const result = await commands.saveNomination({
      entity,
      nomination: nominationInput(draft, mayConfirm),
      stored: stored && { id: stored.id, version: stored.updated_at }
    });
    if (result.type !== 'success') {
      const reason = refusalReason(result);
      if (reason === 'changed') await refreshAll();
      return t(nominationRefusalKey(reason));
    }
    await refreshAll();
    onSaved(
      t(SAVED_KEYS[loseConfirmation ? 'unconfirmed' : 'saved'][result.data.parentsCreated ? 'withParents' : 'alone'])
    );
  }
</script>

<!-- bind: keep — dialog is a $state single ref; read in open() -->
<AdminDialog
  bind:this={dialog}
  title={t(stored ? 'adminApp.nominations.edit' : 'adminApp.nominations.add')}
  confirmLabel={t('adminApp.nominations.save')}
  onConfirm={save}
  confirmTestId="admin-nomination-save"
  data-testid="admin-nomination-dialog">
  <NominationFields
    {choices}
    type={entity.type}
    bind:draft
    {mayConfirm}
    {loseConfirmation}
    {stored}
    requested={stored?.parent_status === 'requested' ? parentName(stored, ctx.locale) : undefined}
    {missing}
    id={uid}
    testId="admin-nomination" />
</AdminDialog>
