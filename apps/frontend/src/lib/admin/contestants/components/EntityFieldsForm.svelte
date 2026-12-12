<!--@component

# Entity fields form

The names of a contestant as an admin edits them, posted to the page's `saveFields` action.

- A candidate has a first and a last name and a short name; an organization has a name and a short name. A short name, and an organization's name, has one input per locale, labelled with its language and prefilled from the stored text of that locale. Saving one locale keeps every other stored one: the action merges what was submitted over what is stored.
- The form carries the version the entity was loaded with, so a save over a newer row is refused.
- After such a refusal (`changed` set) the form says so in visible text beside its fields; the page's status line is what announces the refusal. The page then gives it the entity as it now is, so every input and the version are the current row's, and a second save cannot write the stale values of an untouched field back.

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
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { EditedLocale, EntityFieldsFormProps } from './ContestantPage.type';

  let { entity, locales, changed = false, submit, ...restProps }: EntityFieldsFormProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const uid = $props.id();

  function localizedLabel(field: TranslationKey, locale: EditedLocale): string {
    return t('adminApp.contestants.fields.localized', { field: t(field), language: locale.name });
  }

  function textIn(value: LocalizedString | null, code: string): string {
    return value && Object.hasOwn(value, code) ? value[code] : '';
  }
</script>

{#snippet localizedInputs(column: string, field: TranslationKey, value: LocalizedString | null)}
  <fieldset class="gap-sm flex flex-col">
    <legend class="font-bold">{t(field)}</legend>
    {#each locales as locale (locale.code)}
      {@const id = `${uid}-${column}-${locale.code}`}
      <div class="flex flex-col">
        <label for={id}>{localizedLabel(field, locale)}</label>
        <input
          {id}
          type="text"
          name="{column}.{locale.code}"
          lang={locale.code}
          maxlength="200"
          value={textIn(value, locale.code)}
          class="input input-bordered w-full"
          data-testid="admin-contestant-field-{column}-{locale.code}" />
      </div>
    {/each}
  </fieldset>
{/snippet}

<form
  method="POST"
  action="?/saveFields"
  use:enhance={submit}
  {...concatClass(restProps, 'gap-md flex flex-col')}
  data-testid="admin-contestant-fields-form">
  <input type="hidden" name="expectedVersion" value={entity.version} />

  {#if changed}
    <div class="alert alert-warning" data-testid="admin-contestant-fields-changed">
      {t('adminApp.contestants.changed')}
    </div>
  {/if}

  {#if entity.entityType === 'candidate'}
    <div class="gap-sm flex flex-wrap">
      <div class="flex grow flex-col">
        <label for="{uid}-first" class="font-bold">{t('adminApp.contestants.fields.firstName')}</label>
        <input
          id="{uid}-first"
          type="text"
          name="first_name"
          required
          maxlength="200"
          value={entity.firstName}
          class="input input-bordered w-full"
          data-testid="admin-contestant-field-first_name" />
      </div>
      <div class="flex grow flex-col">
        <label for="{uid}-last" class="font-bold">{t('adminApp.contestants.fields.lastName')}</label>
        <input
          id="{uid}-last"
          type="text"
          name="last_name"
          required
          maxlength="200"
          value={entity.lastName}
          class="input input-bordered w-full"
          data-testid="admin-contestant-field-last_name" />
      </div>
    </div>
  {:else}
    {@render localizedInputs('name', 'adminApp.contestants.fields.name', entity.name)}
  {/if}
  {@render localizedInputs('short_name', 'adminApp.contestants.fields.shortName', entity.shortName)}

  <Button
    type="submit"
    variant="prominent"
    text={t(changed ? 'adminApp.contestants.actions.saveAgain' : 'adminApp.contestants.actions.save')}
    class="self-start"
    data-testid="admin-contestant-fields-save" />
</form>
