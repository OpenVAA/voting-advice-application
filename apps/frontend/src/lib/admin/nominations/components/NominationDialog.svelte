<!--@component

# Nomination dialog

The dialog in which an administrator adds a nomination to an entity or edits one, posted to the page's `saveNomination` action. A refused save stays open and says why; after one over a nomination that has changed, the page's data is read again.

### Properties

- `choices`: what can be chosen.
- `type`: the nominated entity's type.
- `mayConfirm`: whether the caller may confirm nominations.
- `onSaved`: called with the sentence that says the nomination was saved.

### Bindable functions

- `open`: open the dialog, for the stored nomination given or for a new one.

### Usage

```tsx
<NominationDialog bind:this={dialog} {choices} type="alliance" mayConfirm {onSaved} />
```
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { parentName } from '#lib/admin/contestants/nominationParent.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { refreshAll } from '$app/navigation';
  import NominationFields from './NominationFields.svelte';
  import { nominationRefusalKey } from '../labels';
  import { draftOf, missingFields, nominationInput } from '../nominationDraft';
  import type { NominationPanelElement } from '@openvaa/app-shared';
  import type { NominationDraftField } from '../nominationDraft';
  import type { NominationDialogProps } from './NominationDialog.type';

  let { choices, type, mayConfirm, onSaved }: NominationDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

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
    missing = missingFields(draft, choices, type);
    if (missing.length > 0) {
      document.getElementById(`${uid}-${missing[0]}`)?.focus();
      return t(`adminApp.nominations.errors.${missing[0]}`);
    }
    const result = await postAction('saveNomination', {
      nomination: JSON.stringify(nominationInput(draft, mayConfirm)),
      ...(stored && { nominationId: stored.id, version: stored.updated_at })
    });
    if (result?.type !== 'success') {
      const data = result?.type === 'failure' ? result.data : undefined;
      if (data?.reason === 'changed') await refreshAll();
      return t(nominationRefusalKey(data));
    }
    await refreshAll();
    onSaved(
      t(SAVED_KEYS[loseConfirmation ? 'unconfirmed' : 'saved'][result.data?.parentsCreated ? 'withParents' : 'alone'])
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
    {type}
    bind:draft
    {mayConfirm}
    {loseConfirmation}
    {stored}
    requested={stored?.parent_status === 'requested' ? parentName(stored, ctx.locale) : undefined}
    {missing}
    id={uid}
    testId="admin-nomination" />
</AdminDialog>
