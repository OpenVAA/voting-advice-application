<!--@component

# Entity fields form

The names of a contestant as an admin edits them, posted to the page's `saveFields` action.

- A candidate has a first and a last name and a short name; an organization has a name and a short name. A short name, and an organization's name, has one input per locale, labelled with its language and prefilled from the stored text of that locale. Saving one locale keeps every other stored one: the action merges what was submitted over what is stored.
- The form carries the version the entity was loaded with, so a save over a newer row is refused.
- After such a refusal (`changed` set) the form says so. The page then gives it the entity as it now is, so every input and the version are the current row's, and a second save cannot write the stale values of an untouched field back.

### Properties

- `entity`: the entity as the page loaded it.
- `locales`: the locales a localized name is edited in.
- `changed`: whether the last save was refused because the entity had changed.
- `submit`: the enhance callback of the form.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<EntityFieldsForm {entity} {locales} {changed} {submit} />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { LocalizedText } from '@openvaa/app-shared';
  import type { EntityFieldsFormProps } from './ContestantPage.type';

  let { entity, locales, changed = false, submit, ...restProps }: EntityFieldsFormProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const uid = $props.id();

  function valuesOf(value: LocalizedText | null): Record<string, string> {
    return value ?? {};
  }
</script>

<form
  method="POST"
  action="?/saveFields"
  use:enhance={submit}
  {...concatClass(restProps, 'gap-md flex flex-col')}
  data-testid="admin-contestant-fields-form">
  <input type="hidden" name="expectedVersion" value={entity.version} />

  {#if changed}
    <StatusBanner
      mode="alert"
      tone="warning"
      message={t('adminApp.contestants.changed')}
      data-testid="admin-contestant-fields-changed" />
  {/if}

  {#if entity.entityType === 'candidate'}
    <div class="gap-sm flex flex-wrap">
      <FormField
        kind="text"
        id="{uid}-first"
        label={t('adminApp.contestants.fields.firstName')}
        name="first_name"
        required
        maxlength={200}
        value={entity.firstName}
        containerProps={{ class: 'grow' }}
        data-testid="admin-contestant-field-first_name" />
      <FormField
        kind="text"
        id="{uid}-last"
        label={t('adminApp.contestants.fields.lastName')}
        name="last_name"
        required
        maxlength={200}
        value={entity.lastName}
        containerProps={{ class: 'grow' }}
        data-testid="admin-contestant-field-last_name" />
    </div>
  {:else}
    <LocalizedField
      id="{uid}-name"
      label={t('adminApp.contestants.fields.name')}
      name="name"
      {locales}
      values={valuesOf(entity.name)}
      maxlength={200}
      testIdPrefix="admin-contestant-field-name" />
  {/if}
  <LocalizedField
    id="{uid}-short_name"
    label={t('adminApp.contestants.fields.shortName')}
    name="short_name"
    {locales}
    values={valuesOf(entity.shortName)}
    maxlength={200}
    testIdPrefix="admin-contestant-field-short_name" />

  <Button
    type="submit"
    variant="main"
    text={t(changed ? 'adminApp.contestants.actions.saveAgain' : 'adminApp.contestants.actions.save')}
    class="w-auto self-start"
    data-testid="admin-contestant-fields-save" />
</form>
