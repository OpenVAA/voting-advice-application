<!--@component

# Unknown values

The constituencies and parties an official list calls something the project does not know, each with a select of what it is here. A text stays in the section once decided, so that its choice can be changed or dropped.

### Properties

- `valueTexts`: the texts, by field, each with how many rows have it and what was chosen.
- `data`: what the list was compared with.
- `labels`: the names of what the list was compared with.
- `onChoose`: called with what was chosen for a text.
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { UnknownValuesProps } from './UnknownValues.type';

  let { valueTexts, data, labels, onChoose }: UnknownValuesProps = $props();

  const { t } = getAdminContext();

  /** The select's value while nothing is chosen. An empty one is no party. */
  const UNSET = 'unset';

  const uid = $props.id();
  const headingId = `${uid}-heading`;
</script>

<section class="gap-md flex flex-col" aria-labelledby={headingId} data-testid="admin-list-values">
  <h2 id={headingId}>{t('adminApp.officialList.values.title')}</h2>
  <p>{t('adminApp.officialList.values.hint')}</p>
  {#each ['constituency', 'party'] as const as field (field)}
    {#each valueTexts[field] as { key, text, count, chosen } (key)}
      <FormField
        type="select"
        label={t(`adminApp.officialList.values.${field}`, { text: text || '–', count })}
        value={chosen ?? UNSET}
        onchange={({ currentTarget: { value } }) => onChoose(field, key, value === UNSET ? undefined : value)}
        data-testid="admin-list-value-{field}">
        <option value={UNSET}>{t('adminApp.officialList.values.unset')}</option>
        {#if field === 'party' && !data.election.parent_required}
          <option value="">{t('adminApp.officialList.values.noParty')}</option>
        {/if}
        {#each field === 'party' ? data.organizations : data.constituencies as { id } (id)}
          <option value={id}>{labels.valueName(id)}</option>
        {/each}
      </FormField>
    {/each}
  {/each}
</section>
