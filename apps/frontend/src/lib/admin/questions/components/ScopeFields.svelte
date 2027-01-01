<!--@component

# Scope fields

The filters of the Admin App's category and question forms, inside the form's own scope section: where the category or the question applies. Each is one searchable list of the shared `Input`; nothing chosen in a filter means all of them, which the field says as "No filter".

- **Elections:** posted as `election_ids`, shown only when the project has more than one election; otherwise the stored elections are posted unchanged in hidden inputs.
- **Constituencies:** posted as `constituency_ids`, shown only when the project has any.
- **Who answers:** the entity types the forms offer, posted as `entity_type`.
- A choice is told to the form around the filters as a `change` event, once its hidden inputs are written.
- Once something is chosen, the list's first option is "No filter", which takes the others away.
- A filter with one option has nothing to choose: its field is closed and shows the option.
- With `allowed`, a filter offers only what its list names, besides what is chosen already, and `note` says why the rest is left out.
- An `unknownScope` error is shown on the first filter shown.

### Properties

- `id`: the base of the ids: `{id}-elections`, `{id}-constituencies` and `{id}-entity-types`, each field the filter's id with `-first`.
- `elections`, `constituencies`: the project's elections and constituencies, each with its name.
- `selectedElections`, `selectedConstituencies`, `selectedEntityTypes`: what is chosen. Bindable.
- `initialElections`: the stored elections, posted while their filter is hidden.
- `allowed`: the lists the filters stay within, each all when `null` or empty.
- `note`: a sentence shown on a filter that leaves options out.
- `hint`: the hint shown on each filter.
- `scopeError`: the `unknownScope` message, or `undefined`.
- `testIdPrefix`: the prefix of the filters' test ids.
- `entityTypeLabel`: the label of an entity type.

### Usage

```tsx
<ScopeFields id={uid} {elections} {constituencies} bind:selectedElections bind:selectedConstituencies bind:selectedEntityTypes initialElections={initial.elections} hint={t('adminApp.questions.fields.scopeHint')} scopeError={errorOn('scope')} testIdPrefix="admin-question-category" entityTypeLabel={(type) => t(`adminApp.questions.entityTypes.${type}`)} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { FORM_ENTITY_TYPES, scopeErrorGroup, scopeGroupIds } from '#lib/admin/questions/scopeFields.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { ScopeGroup } from '#lib/admin/questions/scopeFields.ts';
  import type { ScopeFieldsProps } from './ScopeFields.type';

  /** The option that clears a filter. No election, constituency or entity type has this id. */
  const NO_FILTER = '';

  let {
    id,
    elections,
    constituencies,
    selectedElections = $bindable([]),
    selectedConstituencies = $bindable([]),
    selectedEntityTypes = $bindable([]),
    initialElections,
    allowed,
    note,
    hint,
    scopeError,
    testIdPrefix,
    entityTypeLabel
  }: ScopeFieldsProps = $props();

  const { t } = getAppContext();

  const ids = $derived(scopeGroupIds(id));
  const errorGroup = $derived(scopeErrorGroup({ elections, constituencies }));

  type Option = { id: string; label: string };
  type Filter = {
    group: ScopeGroup;
    name: string;
    label: string;
    testId: string;
    /** What the filter offers. */
    options: Array<Option>;
    /** Whether the list the filter stays within leaves some out. */
    narrowed: boolean;
    selected: Array<string>;
    select: (next: Array<string>) => void;
  };

  /** The options a filter offers: those its allowed list names, and those chosen already. */
  function offered(all: Array<Option>, within: ReadonlyArray<string> | null | undefined, selected: Array<string>) {
    if (!within?.length) return { options: all, narrowed: false };
    const options = all.filter((option) => within.includes(option.id) || selected.includes(option.id));
    return { options, narrowed: options.length < all.length };
  }

  const filters = $derived<Array<Filter>>([
    ...(elections.length > 1
      ? [
          {
            group: 'elections' as const,
            name: 'election_ids',
            label: t('adminApp.questions.fields.elections'),
            testId: `${testIdPrefix}-elections`,
            ...offered(
              elections.map(({ id, name }) => ({ id, label: name })),
              allowed?.elections,
              selectedElections
            ),
            selected: selectedElections,
            select: (next: Array<string>) => (selectedElections = next)
          }
        ]
      : []),
    ...(constituencies.length > 0
      ? [
          {
            group: 'constituencies' as const,
            name: 'constituency_ids',
            label: t('adminApp.questions.fields.constituencies'),
            testId: `${testIdPrefix}-constituencies`,
            ...offered(
              constituencies.map(({ id, name }) => ({ id, label: name })),
              allowed?.constituencies,
              selectedConstituencies
            ),
            selected: selectedConstituencies,
            select: (next: Array<string>) => (selectedConstituencies = next)
          }
        ]
      : []),
    {
      group: 'entityTypes' as const,
      name: 'entity_type',
      label: t('adminApp.questions.fields.entityTypes'),
      testId: `${testIdPrefix}-entity-types`,
      ...offered(
        FORM_ENTITY_TYPES.map((type) => ({ id: type, label: entityTypeLabel(type) })),
        allowed?.entityTypes,
        selectedEntityTypes
      ),
      selected: selectedEntityTypes,
      select: (next: Array<string>) => (selectedEntityTypes = next)
    }
  ]);

  const hiddenElections = $derived(
    elections.length > 1 ? [] : initialElections.filter((election) => elections.some(({ id }) => id === election))
  );

  /** Each filter's element. */
  const elements: Partial<Record<ScopeGroup, HTMLElement>> = $state({});

  /** Store a filter's choice and, once its hidden inputs are written, tell the form around it. */
  async function choose(filter: Filter, next: Array<string>): Promise<void> {
    filter.select(next.includes(NO_FILTER) ? [] : next);
    await tick();
    elements[filter.group]?.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function infoOf(filter: Filter, single: boolean): string {
    return [single ? t('adminApp.questions.fields.onlyOption') : hint, filter.narrowed ? note : undefined]
      .filter(Boolean)
      .join(' ');
  }
</script>

{#each hiddenElections as election (election)}
  <input type="hidden" name="election_ids" value={election} />
{/each}

{#each filters as filter (filter.group)}
  {@const single = filter.options.length < 2}
  {@const chosen = filter.selected.filter((value) => filter.options.some((option) => option.id === value))}
  <!-- bind: keep — the filter's element, from which its change is told to the form -->
  <div bind:this={elements[filter.group]} class="scope-filter" class:scope-filter-quiet={single || chosen.length === 0}>
    <Input
      type="select-multiple"
      id="{ids[filter.group]}-first"
      label={filter.label}
      disabled={single}
      placeholder={single || chosen.length > 0 ? undefined : t('adminApp.questions.fields.noFilter')}
      options={[
        ...(chosen.length > 0 && !single ? [{ id: NO_FILTER, label: t('adminApp.questions.fields.noFilter') }] : []),
        ...filter.options
      ]}
      bind:value={
        () => (single ? filter.options.map((option) => option.id) : chosen),
        (next) => {
          if (!single) choose(filter, (next ?? []) as Array<string>);
        }
      }
      info={infoOf(filter, single)}
      error={errorGroup === filter.group ? scopeError : undefined}
      containerProps={{ 'data-testid': filter.testId }} />
    {#each filter.selected as value (value)}
      <input type="hidden" name={filter.name} {value} />
    {/each}
  </div>
{/each}

<style>
  /* With no filter, or nothing to choose, the field itself says so. */
  .scope-filter-quiet :global(input::placeholder) {
    color: var(--color-base-content);
    opacity: 1;
  }
</style>
