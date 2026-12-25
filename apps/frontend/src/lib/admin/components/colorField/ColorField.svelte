<!--@component

# Colour field

A stored colour of an Admin form: the colour itself and the one that replaces it in dark mode, each with the shared colour `Input`, posted as `<name>.normal` and `<name>.dark`.

### Properties

- `label`: the text of the visible label.
- `name`: the name the colours are posted under.
- `value`: the colours the field is filled with.
- `hint`: shown below the first control.
- `error`, `darkError`: the errors of the two controls.
- `id`: the id of the first control; the other has the id `<id>-dark`.

### Usage

```tsx
<ColorField label={t('common.color')} name="color" value={row.color} />
```
-->

<script lang="ts">
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { ColorFieldProps } from './ColorField.type';

  const uid = $props.id();
  let { label, name, value, hint, error, darkError, id = uid, 'data-testid': testId }: ColorFieldProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();
</script>

<div class="gap-xs flex flex-col" data-testid={testId}>
  <Input
    type="color"
    {id}
    name="{name}.normal"
    {label}
    info={hint}
    value={value?.normal}
    {error}
    data-testid={testId && `${testId}-normal`} />
  <Input
    type="color"
    id="{id}-dark"
    name="{name}.dark"
    label={t('adminApp.components.colorField.dark', { label })}
    value={value?.dark}
    error={darkError}
    data-testid={testId && `${testId}-dark`} />
</div>
