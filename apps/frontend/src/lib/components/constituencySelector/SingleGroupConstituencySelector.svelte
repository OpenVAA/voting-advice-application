<!--@component

# Single group constituency selection component

Display constituency selection input for just one `ConstituencyGroup` which is not necessarily tied to a specific `Election`.

### Properties

- `group`: The `ConstituencyGroup` to be show.
- `label`: The `aria-label` and placeholder text for the select input. Default `t('components.constituencySelector.selectPrompt', { constituencyGroup: group.name })`.
- `disableSorting`: If `true`, the `Constituency`s are shown in the order given. By default they are ordered by their `order` and then by name. Default `false`.
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default false
- `selected`: Bindable value for the `Id` of the selected `Constituency`.
- `onChange`: Callback triggered when the selection changes.
- Any valid attributes of a `<select>` element.

### Usage

```tsx
<SingleGroupConstituencySelector
  group={election.constituencyGroups[0]}
  bind:selected={selectedId}
  onChange={(id) => console.info('Selected constituency with id', id)} />
```
-->

<script lang="ts">
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { byOrderThenName } from '#lib/utils/sorting.ts';
  import type { Constituency } from '@openvaa/data';
  import type { SingleGroupConstituencySelectorProps } from './SingleGroupConstituencySelector.type';

  let {
    group,
    label,
    disableSorting,
    onShadedBg,
    selected = $bindable(''),
    onChange,
    ..._restProps
  }: SingleGroupConstituencySelectorProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // `locale` here is the i18n plain-string locale from ComponentContext (NOT the flattened AppContext rune handle); read off `ctx` to keep the audit grep clean.
  const ctx = getComponentContext();
  const { t } = ctx;
  const locale = ctx.locale;

  ////////////////////////////////////////////////////////////////////
  // Intialization
  ////////////////////////////////////////////////////////////////////

  // Provide a default label if not specified
  let effectiveLabel = $derived(
    label ?? t('components.constituencySelector.selectPrompt', { constituencyGroup: group.name })
  );

  ////////////////////////////////////////////////////////////////////
  // Sort items
  ////////////////////////////////////////////////////////////////////

  function sort(constituencies: Array<Constituency>): Array<Constituency> {
    return disableSorting
      ? constituencies
      : constituencies.toSorted(
          byOrderThenName(
            locale,
            (constituency) => constituency.name,
            (constituency) => constituency.id
          )
        );
  }
</script>

<!-- bind: keep — Pattern 2: Select.selected is $bindable('') -->
<Select
  label={effectiveLabel}
  options={sort(group.constituencies).map((c) => ({ id: c.id, label: c.name }))}
  bind:selected
  {onChange}
  {onShadedBg}
  autocomplete={group.singleConstituency ? 'off' : 'on'} />
