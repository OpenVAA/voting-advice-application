<!--@component

# Registration control

Who uses the Contestant App and how they register: a checkbox for each entity type and, under the chosen ones, a checkbox for each way of registering. It holds nothing of its own: it shows `value` and tells every new one.

### Properties

- `legend`, `hint`, `error`, `modeErrors`, `aria-describedby`: what is said of the entity types and of each one's ways of registering.
- `value`, `onChange`: the value shown, and what is called with every new one.
- `types`, `modes`: what is offered. Default: everything
- `id`, `testId`: the base of the ids and of the test ids.
-->

<script lang="ts">
  import { REGISTRATION_MODES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { CheckboxGroup } from '#lib/admin/components/formField/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { servedTypesOf } from '../settingsForm';
  import type { RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
  import type { RegistrationControlProps } from './RegistrationControl.type';

  let {
    legend,
    hint,
    error,
    modeErrors = {},
    value,
    onChange,
    types = SERVED_ENTITY_TYPES,
    modes = REGISTRATION_MODES,
    id,
    'aria-describedby': describedBy,
    testId
  }: RegistrationControlProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const chosen = $derived(servedTypesOf(value).filter((type) => types.includes(type)));
</script>

<div class="gap-sm flex flex-col" data-testid={testId}>
  <CheckboxGroup
    {id}
    {legend}
    {hint}
    {error}
    aria-describedby={describedBy}
    options={types.map((type, i) => ({
      value: type,
      label: t(`adminApp.settings.registration.${type}`),
      id: i === 0 ? `${id}-first` : undefined,
      testId: `${testId}-${type}`
    }))}
    bind:selected={
      () => chosen,
      (types) =>
        onChange(
          Object.fromEntries(types.map((type) => [type, value[type as ServedEntityType] ?? { registrationModes: [] }]))
        )
    } />
  {#each chosen as type (type)}
    <CheckboxGroup
      class="ms-lg"
      id="{id}-{type}"
      legend={t(`adminApp.settings.registration.${type}Modes`)}
      error={modeErrors[type]}
      options={modes.map((mode, i) => ({
        value: mode,
        label: t(`adminApp.settings.options.registration.${mode}`),
        id: i === 0 ? `${id}-${type}-first` : undefined,
        testId: `${testId}-${type}-${mode}`
      }))}
      bind:selected={
        () => value[type]?.registrationModes ?? [],
        (modes) => onChange({ ...value, [type]: { registrationModes: modes as Array<RegistrationMode> } })
      } />
  {/each}
</div>
