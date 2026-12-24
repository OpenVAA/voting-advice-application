<!--@component

# Scope fields

The scope groups of the Admin App's category and question forms, inside the form's own scope section. Nothing checked in a group means all of them.

- **Elections:** a checkbox group posted as `election_ids`, shown only when the project has more than one election; otherwise the stored elections are posted unchanged in hidden inputs.
- **Constituencies:** a scrollable checkbox group posted as `constituency_ids`, shown only when the project has any.
- **Who answers:** a checkbox group of the entity types the forms offer, posted as `entity_type`.
- An `unknownScope` error is shown on the first group shown.

### Properties

- `id`: the base of the ids: `{id}-elections`, `{id}-constituencies` and `{id}-entity-types`, each group's first option the group's id with `-first`.
- `elections`, `constituencies`: the project's elections and constituencies, each with its name.
- `selectedElections`, `selectedConstituencies`, `selectedEntityTypes`: what is checked. Bindable.
- `initialElections`: the stored elections, posted while their group is hidden.
- `hint`: the hint shown on each group.
- `scopeError`: the `unknownScope` message, or `undefined`.
- `testIdPrefix`: the prefix of the groups' test ids.
- `entityTypeLabel`: the label of an entity type.

### Usage

```tsx
<ScopeFields id={uid} {elections} {constituencies} bind:selectedElections bind:selectedConstituencies bind:selectedEntityTypes initialElections={initial.elections} hint={t('adminApp.questions.fields.scopeHint')} scopeError={errorOn('scope')} testIdPrefix="admin-question-category" entityTypeLabel={(type) => t(`adminApp.questions.entityTypes.${type}`)} />
```
-->

<script lang="ts">
  import { CheckboxGroup } from '#lib/admin/components/formField/index.ts';
  import { FORM_ENTITY_TYPES, scopeErrorGroup, scopeGroupIds } from '#lib/admin/questions/scopeFields.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { ScopeFieldsProps } from './ScopeFields.type';

  let {
    id,
    elections,
    constituencies,
    selectedElections = $bindable([]),
    selectedConstituencies = $bindable([]),
    selectedEntityTypes = $bindable([]),
    initialElections,
    hint,
    scopeError,
    testIdPrefix,
    entityTypeLabel
  }: ScopeFieldsProps = $props();

  const { t } = getAppContext();

  const ids = $derived(scopeGroupIds(id));
  const errorGroup = $derived(scopeErrorGroup({ elections, constituencies }));

  function optionsOf(
    group: 'elections' | 'constituencies',
    items: ReadonlyArray<{ id: string; name: string }>
  ): Array<{ value: string; label: string; id?: string }> {
    return items.map((item, index) => ({
      value: item.id,
      label: item.name,
      id: index === 0 ? `${ids[group]}-first` : undefined
    }));
  }

  const electionOptions = $derived(optionsOf('elections', elections));
  const constituencyOptions = $derived(optionsOf('constituencies', constituencies));
  const entityTypeOptions = $derived(
    FORM_ENTITY_TYPES.map((type, index) => ({
      value: type,
      label: entityTypeLabel(type),
      id: index === 0 ? `${ids.entityTypes}-first` : undefined
    }))
  );
  const hiddenElections = $derived(
    elections.length > 1 ? [] : initialElections.filter((election) => elections.some(({ id }) => id === election))
  );
</script>

{#if elections.length > 1}
  <CheckboxGroup
    id={ids.elections}
    legend={t('adminApp.questions.fields.elections')}
    name="election_ids"
    options={electionOptions}
    bind:selected={selectedElections}
    {hint}
    error={errorGroup === 'elections' ? scopeError : undefined}
    data-testid="{testIdPrefix}-elections" />
{:else}
  {#each hiddenElections as election (election)}
    <input type="hidden" name="election_ids" value={election} />
  {/each}
{/if}

{#if constituencies.length > 0}
  <CheckboxGroup
    id={ids.constituencies}
    legend={t('adminApp.questions.fields.constituencies')}
    name="constituency_ids"
    options={constituencyOptions}
    bind:selected={selectedConstituencies}
    scrollable
    {hint}
    error={errorGroup === 'constituencies' ? scopeError : undefined}
    data-testid="{testIdPrefix}-constituencies" />
{/if}

<CheckboxGroup
  id={ids.entityTypes}
  legend={t('adminApp.questions.fields.entityTypes')}
  name="entity_type"
  options={entityTypeOptions}
  bind:selected={selectedEntityTypes}
  {hint}
  error={errorGroup === 'entityTypes' ? scopeError : undefined}
  data-testid="{testIdPrefix}-entity-types" />
