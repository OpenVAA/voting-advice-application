<!--@component

# Entity fields form

The names of a contestant as an admin edits them, posted to the page's `saveFields` action.

- The name fields are `EntityProfileFields`, as in the Contestant App's profile: a candidate's first and last name, an organization's name and short name with a field for each locale. A candidate's short name is one more field for each locale beside them. The edited values are posted in hidden inputs, the person names as `first_name` and `last_name` and a localized name as one `name.<locale>` or `short_name.<locale>` for each supported locale. Saving keeps every stored locale the form does not edit: the action merges what was submitted over what is stored.
- The form ends in the save row, `FormActions`: Save, the primary button, stays at the bottom of the window while the form is on screen. There is no Cancel: the page has several sections and a Back link, so a Cancel here would have no single meaning.
- While a required name is empty (a candidate's first or last name, an organization's name in the required locale) the Save button is blocked: a sentence above it says why, and pressing it moves focus to the first empty field. The action refuses such a save as well.
- The outcome of the latest fields save (`status`) is shown above Save as a visible copy the admin can dismiss; it is not a live region, because the page remounts the form on every new version and announces the outcome from a live region of its own.
- The form carries the version the entity was loaded with, so a save over a newer row is refused.
- After such a refusal (`changed` set) the save row says so in a static message above Save; the page's live region is what announces the refusal. The page then gives it the entity as it now is, so every field and the version are the current row's, and a second save cannot write the stale values of an untouched field back.

### Properties

- `entity`: the entity as the page loaded it.
- `changed`: whether the last save was refused because the entity had changed.
- `submit`: the enhance callback of the form.
- `status`: the outcome of the latest fields save, shown above Save.
- `statusTone`: the tone of `status`. Default: `'success'`
- `statusKey`: what a dismissal of `status` hides, new per save.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<EntityFieldsForm {entity} {changed} {submit} {status} {statusKey} />
```
-->

<script lang="ts">
  import { isLocalizedString, staticSettings } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { entityDescriptorOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { isRequiredNameMissing } from '#lib/contestant/utils/nameRule.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { EntityProfileFields } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';
  import type { EntityProfileFieldValues } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import type { EntityFieldsFormProps } from './EntityFieldsForm.type';

  let {
    entity,
    changed = false,
    submit,
    status,
    statusTone = 'success',
    statusKey,
    ...restProps
  }: EntityFieldsFormProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const uid = $props.id();

  const TEST_ID_PREFIX = 'admin-contestant-';

  /** The edited values, replaced whole on every edit: the fields clone what they are given, which a deep state proxy would not allow. Seeded once from the loaded entity; the page remounts the form on every new version. */
  let values = $state.raw<EntityProfileFieldValues>(untrack(() => valuesOf(entity)));

  function valuesOf(entity: EntityFieldsFormProps['entity']): EntityProfileFieldValues {
    const shortName = entity.shortName ?? undefined;
    return entity.entityType === 'candidate'
      ? { text: { firstName: entity.firstName, lastName: entity.lastName }, byLocale: { shortName } }
      : { text: {}, byLocale: { name: entity.name ?? undefined, shortName } };
  }

  function handleNameChange(property: IdentityFieldDescriptor['property'], value: unknown): void {
    const plain = $state.snapshot(value);
    values =
      property === 'firstName' || property === 'lastName'
        ? { ...values, text: { ...values.text, [property]: typeof plain === 'string' ? plain : '' } }
        : { ...values, byLocale: { ...values.byLocale, [property]: isLocalizedString(plain) ? plain : undefined } };
  }

  /** The required name fields that are empty, in the order they are shown. */
  const missingFields = $derived(
    entityDescriptorOf(entity.entityType).identityFields.filter((field) => isRequiredNameMissing(field, values))
  );

  /** Move focus to the first empty required name: a single-line field carries its test id itself, a multilingual one on its container, where the required locale's field is the one marked as required. */
  function focusMissingField(): void {
    const [field] = missingFields;
    if (!field) return;
    const element = document.querySelector<HTMLElement>(`[data-testid="${TEST_ID_PREFIX}${field.testId}"]`);
    const control =
      element instanceof HTMLInputElement
        ? element
        : (element?.querySelector<HTMLInputElement>('input[aria-required="true"]') ??
          element?.querySelector<HTMLInputElement>('input'));
    control?.focus();
  }

  function textIn(value: LocalizedString | undefined, code: string): string {
    return value && Object.hasOwn(value, code) ? value[code] : '';
  }
</script>

{#snippet localizedHiddenInputs(column: string, value: LocalizedString | undefined)}
  {#each staticSettings.supportedLocales as { code } (code)}
    <input type="hidden" name="{column}.{code}" value={textIn(value, code)} />
  {/each}
{/snippet}

<form
  method="POST"
  action="?/saveFields"
  use:enhance={submit}
  {...concatClass(restProps, 'gap-md flex flex-col')}
  data-testid="admin-contestant-fields-form">
  <input type="hidden" name="expectedVersion" value={entity.version} />

  <EntityProfileFields
    type={entity.entityType}
    {values}
    nameEditable
    onNameChange={handleNameChange}
    testIdPrefix={TEST_ID_PREFIX} />

  {#if entity.entityType === 'candidate'}
    <Input
      type="text-multilingual"
      id="{uid}-short-name"
      label={t('common.shortName')}
      value={values.byLocale.shortName}
      multilingualInfo=""
      onShadedBg
      containerProps={{ 'data-testid': `${TEST_ID_PREFIX}profile-short-name` }}
      onChange={(value) => handleNameChange('shortName', value)} />
    <input type="hidden" name="first_name" value={values.text.firstName ?? ''} />
    <input type="hidden" name="last_name" value={values.text.lastName ?? ''} />
  {:else}
    {@render localizedHiddenInputs('name', values.byLocale.name)}
  {/if}
  {@render localizedHiddenInputs('short_name', values.byLocale.shortName)}

  <FormActions
    submitLabel={t(changed ? 'adminApp.contestants.actions.saveAgain' : 'adminApp.contestants.actions.save')}
    submitDisabled={missingFields.length > 0}
    submitDisabledReasonId={missingFields.length > 0 ? `${uid}-name-missing` : undefined}
    onDisabledPress={focusMissingField}
    {status}
    {statusTone}
    {statusKey}
    statusLive={false}
    submitTestId="admin-contestant-fields-save"
    statusTestId="admin-contestant-fields-status">
    {#snippet messages()}
      {#if missingFields.length > 0}
        <p id="{uid}-name-missing" class="small-info">{t('adminApp.contestants.fields.nameMissing')}</p>
      {/if}
      {#if changed}
        <StatusBanner
          mode="static"
          tone="warning"
          message={t('adminApp.contestants.changed')}
          data-testid="admin-contestant-fields-changed" />
      {/if}
    {/snippet}
  </FormActions>
</form>
