<!--@component

# List mapping

Which column of a read official list holds what, and what its rows are matched with candidates by. The comparison can be asked for once the list says who each person is, and where and for whom they stand when the election needs it.

### Properties

- `table`: the read file.
- `mapping`: which column holds what.
- `criteria`: what the rows are matched by.
- `partyNeeded`: whether every nomination of the election needs a party.
- `constituencyNeeded`: whether the election has several constituencies.
- `busy`: whether the comparison is being made.
- `onChange`: called with the mapping and the criteria when either is changed.
- `onCompare`: called when the comparison is asked for.
-->

<script lang="ts">
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { criteriaOf, identifiesPeople } from '../columns';
  import { LIST_FIELDS } from '../officialList.type';
  import type { ListCriterion, ListField } from '../officialList.type';
  import type { ListMappingProps } from './ListMapping.type';

  let { table, mapping, criteria, partyNeeded, constituencyNeeded, busy, onChange, onCompare }: ListMappingProps =
    $props();

  const { t } = getAppContext();
  const uid = $props.id();
  const reasonId = `${uid}-reason`;

  const offered = $derived(criteriaOf(mapping));
  /** Why the list cannot be compared as it is mapped. */
  const problem = $derived.by(() => {
    if (!identifiesPeople(criteria)) return t('adminApp.officialList.mapping.problems.people');
    if (constituencyNeeded && mapping.constituency === undefined)
      return t('adminApp.officialList.mapping.problems.constituency');
    if (partyNeeded && mapping.party === undefined) return t('adminApp.officialList.mapping.problems.party');
    return '';
  });

  /** Give a field a column, taking it from the field that had it. A field new to the list is matched by at once. */
  function setColumn(field: ListField, value: string): void {
    const others = Object.fromEntries(
      Object.entries(mapping).filter(([other, column]) => other !== field && `${column}` !== value)
    );
    const next = value === '' ? others : { ...others, [field]: Number(value) };
    onChange({
      mapping: next,
      criteria: criteriaOf(next).filter((criterion) => !offered.includes(criterion) || criteria.includes(criterion))
    });
  }

  function columnLabel(column: number): string {
    const sample = table.rows.find((row) => row[column]?.trim())?.[column];
    const header = table.header[column]?.trim() || t('adminApp.officialList.mapping.unnamed', { column: column + 1 });
    return sample ? t('adminApp.officialList.mapping.column', { header, sample }) : header;
  }
</script>

<fieldset class="gap-md grid md:grid-cols-2" data-testid="admin-list-mapping">
  <legend class={labelClass}>{t('adminApp.officialList.mapping.title')}</legend>
  <p class="md:col-span-2">{t('adminApp.officialList.mapping.hint')}</p>
  {#each LIST_FIELDS as field (field)}
    <FormField
      type="select"
      label={t(`adminApp.officialList.fields.${field}`)}
      value={`${mapping[field] ?? ''}`}
      onchange={(event) => setColumn(field, event.currentTarget.value)}
      data-testid="admin-list-field-{field}">
      <option value="">{t('adminApp.officialList.mapping.none')}</option>
      {#each table.header as _, column (column)}
        <option value={`${column}`}>{columnLabel(column)}</option>
      {/each}
    </FormField>
  {/each}
</fieldset>

<CheckboxGroup
  legend={t('adminApp.officialList.mapping.matchBy')}
  hint={t('adminApp.officialList.mapping.matchByHint')}
  options={offered.map((criterion) => ({
    value: criterion,
    label: t(
      criterion === 'name' ? 'adminApp.officialList.criteria.name' : `adminApp.officialList.fields.${criterion}`
    ),
    testId: `admin-list-criterion-${criterion}`
  }))}
  selected={criteria}
  onChange={(selected) => onChange({ mapping, criteria: selected as Array<ListCriterion> })}
  data-testid="admin-list-criteria" />

<!-- Mounted while empty too, so that a screen reader announces the text put in it. -->
<p id={reasonId} role="status" data-testid="admin-list-problem">{problem}</p>
<Button
  type="button"
  variant="main"
  class="w-auto self-start"
  text={t('adminApp.officialList.mapping.compare')}
  loading={busy}
  loadingText={t('adminApp.officialList.mapping.comparing')}
  disabled={problem !== ''}
  disabledReasonId={problem ? reasonId : undefined}
  onclick={onCompare}
  data-testid="admin-list-compare" />
