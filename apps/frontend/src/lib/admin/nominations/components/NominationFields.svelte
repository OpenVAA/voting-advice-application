<!--@component

# Nomination fields

The controls a nomination is filled in with: the election, the constituency, the round, the party, faction or alliance it is under, the number and whether it is confirmed.

- Only the elections whose nomination shape admits the entity's type are offered, and a parent is asked for only where the chosen election admits one.
- Choosing an election drops a constituency or a parent that it does not have, and chooses its only constituency.
- The round is asked for only in an election with several.
- A nomination that asks for a parent can keep asking for it, and cannot be confirmed while it does.
- A nomination is confirmed only under a confirmed parent, so ticking Confirmed offers to confirm what it is under too. Unticking it says how many nominations under it lose their confirmation.

### Properties

- `choices`: what can be chosen.
- `type`: the nominated entity's type.
- `draft`: the choices made so far, bindable.
- `optional`: whether the entity can be left without a nomination. Default: `false`
- `mayConfirm`: whether the caller may confirm nominations.
- `loseConfirmation`: whether a save takes the nomination's confirmation away, which the fields then say. Default: `false`
- `stored`: the stored nomination, whose parent's confirmation is then known.
- `requested`: the name of the parent the stored nomination asks for.
- `missing`: the fields that were left empty.
- `id`, `testId`: the start of the controls' ids and `data-testid`s.
- `onChange`: called after every choice.

### Usage

```tsx
<NominationFields {choices} type="candidate" bind:draft mayConfirm {missing} id="{uid}-nomination" testId="admin-nomination" />
```
-->

<script lang="ts">
  import { MAX_ELECTION_SYMBOL_LENGTH } from '@openvaa/app-shared';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Picker, sortedOptions } from '#lib/admin/components/picker/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { PARENT_LABELS } from '../labels';
  import {
    electionOf,
    isRound,
    KEEP_PARENT,
    mayNeedParentConfirmed,
    parentRule,
    parentValue,
    withElection
  } from '../nominationDraft';
  import type { NominationDraftField } from '../nominationDraft';
  import type { NominationFieldsProps } from './NominationFields.type';

  let {
    choices,
    type,
    draft = $bindable(),
    optional = false,
    mayConfirm,
    loseConfirmation = false,
    stored,
    requested,
    missing = [],
    id,
    testId,
    onChange
  }: NominationFieldsProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const election = $derived(electionOf(draft, choices));
  const rule = $derived(parentRule(election?.shape, type));

  const constituencyOptions = $derived(
    sortedOptions(
      (election?.constituencies ?? []).map((value) => ({ value, label: nameOf(choices.constituencies[value]) })),
      ctx.locale
    )
  );
  const parentOptions = $derived([
    ...(requested === undefined
      ? []
      : [{ value: KEEP_PARENT, label: t('adminApp.nominations.keepRequest', { name: requested }) }]),
    ...sortedOptions(
      choices.parents
        .filter((parent) => rule.types.includes(parent.type))
        .map((parent) => ({
          value: parentValue(parent),
          label: nameOf(parent.name),
          description: parent.of === undefined ? undefined : nameOf(parent.of)
        })),
      ctx.locale
    )
  ]);

  const ERROR_KEYS = {
    election: 'adminApp.nominations.errors.election',
    constituency: 'adminApp.nominations.errors.constituency',
    round: 'adminApp.nominations.errors.round',
    parent: 'adminApp.nominations.errors.parent'
  } as const;

  function nameOf(name: Parameters<typeof translate>[0]): string {
    return translate(name, ctx.locale) || t('adminApp.contestants.noName');
  }

  function errorOn(field: NominationDraftField): string | undefined {
    return missing.includes(field) && !(field === 'round' ? isRound(draft.round) : draft[field])
      ? t(ERROR_KEYS[field])
      : undefined;
  }

  function change(next: Partial<typeof draft>): void {
    draft = { ...draft, ...next };
    onChange?.();
  }
</script>

<div class="gap-md flex flex-col">
  {#if choices.elections.length === 0}
    <p data-testid="{testId}-no-elections">{t('adminApp.nominations.noElections')}</p>
  {:else}
    <FormField
      type="select"
      id="{id}-election"
      label={t('adminApp.contestants.nominations.fields.election')}
      required={!optional}
      value={draft.election}
      error={errorOn('election')}
      onchange={(event) => change(withElection(draft, event.currentTarget.value, choices, type))}
      data-testid="{testId}-election">
      <option value="">{t(optional ? 'adminApp.nominations.notYet' : 'adminApp.nominations.chooseElection')}</option>
      {#each choices.elections as { id: value, name } (value)}
        <option {value}>{nameOf(name)}</option>
      {/each}
    </FormField>
    {#if election}
      <Picker
        id="{id}-constituency"
        label={t('adminApp.contestants.nominations.fields.constituency')}
        options={constituencyOptions}
        required
        value={draft.constituency}
        error={errorOn('constituency')}
        onChange={(constituency: string) => change({ constituency })}
        inputTestId="{testId}-constituency" />
      {#if election.multipleRounds || election.round > 1}
        <FormField
          type="text"
          inputmode="numeric"
          id="{id}-round"
          label={t('adminApp.nominations.round')}
          required
          value={draft.round}
          error={errorOn('round')}
          oninput={(event) => change({ round: event.currentTarget.value.trim() })}
          data-testid="{testId}-round" />
      {/if}
      {#if rule.types.length > 0}
        <Picker
          id="{id}-parent"
          label={t(PARENT_LABELS[type])}
          hint={t(rule.required ? 'adminApp.nominations.parentHint' : 'adminApp.nominations.parentOptionalHint')}
          options={parentOptions}
          required={rule.required}
          value={draft.parent}
          error={errorOn('parent')}
          onChange={(parent: string) => change({ parent })}
          inputTestId="{testId}-parent" />
      {/if}
      <FormField
        type="text"
        id="{id}-symbol"
        label={t('adminApp.contestants.nominations.fields.symbol')}
        maxlength={MAX_ELECTION_SYMBOL_LENGTH}
        value={draft.symbol}
        oninput={(event) => change({ symbol: event.currentTarget.value })}
        data-testid="{testId}-symbol" />
      {#if mayConfirm && draft.parent !== KEEP_PARENT}
        <FormField
          type="checkbox"
          id="{id}-confirmed"
          label={t('adminApp.contestants.columns.confirmed')}
          hint={t('adminApp.nominations.confirmedHint')}
          checked={draft.confirmed}
          onchange={(event) => change({ confirmed: (event.currentTarget as HTMLInputElement).checked })}
          data-testid="{testId}-confirmed" />
        {#if mayNeedParentConfirmed(draft, type, stored)}
          <FormField
            type="checkbox"
            id="{id}-confirm-parents"
            label={t('adminApp.nominations.confirmParents')}
            hint={t('adminApp.nominations.confirmParentsHint')}
            checked={draft.confirmParents}
            onchange={(event) => change({ confirmParents: (event.currentTarget as HTMLInputElement).checked })}
            data-testid="{testId}-confirm-parents" />
        {:else if !draft.confirmed && stored?.confirmed && stored.confirmed_under > 0}
          <p data-testid="{testId}-also-unconfirms">
            {t('adminApp.nominations.alsoUnconfirms', { count: stored.confirmed_under })}
          </p>
        {/if}
      {:else if mayConfirm}
        <p data-testid="{testId}-requested">{t('adminApp.nominations.requestedUnconfirmed')}</p>
      {:else if loseConfirmation}
        <p data-testid="{testId}-unconfirms">{t('adminApp.nominations.editUnconfirms')}</p>
      {/if}
    {/if}
  {/if}
</div>
