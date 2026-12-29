<!--@component

# Entity fields form

The names and the portrait or logo of a contestant as an admin edits them, saved together.

- The name fields are `EntityProfileFields`, as in the Contestant App's profile: a candidate's first and last name, an organization's name and short name with a field for each locale. A candidate's short name is one more field for each locale beside them. Saving keeps every stored locale the form does not edit: the server merges what was sent over what is stored.
- The form ends in the save row, `FormActions`: Save, the primary button, stays at the bottom of the window while there is something to save or to say. There is no Cancel: the page has several sections and a Back link, so a Cancel here would have no single meaning.
- While a required name is empty (a candidate's first or last name, an organization's name in the required locale) the Save button is blocked: a sentence above it says why, and pressing it moves focus to the first empty field. The server refuses such a save as well.
- The outcome of the latest fields save (`status`) is shown above Save as a visible copy the admin can dismiss; it is not a live region, because the page remounts the form on every new version and announces the outcome from a live region of its own.
- The save names the version the entity was loaded with, so a save over a newer row is refused.
- After such a refusal (`changed` set) the save row says so in a static message above Save; the page's live region is what announces the refusal. The page then gives it the entity as it now is, so every field and the version are the current row's, and a second save cannot write the stale values of an untouched field back.

### Properties

- `entity`: the entity as the page loaded it.
- `changed`: whether the last save was refused because the entity had changed.
- `send`: gives the form its Command and the page the outcome.
- `status`: the outcome of the latest fields save, shown above Save, as `FormActions` takes it.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<EntityFieldsForm {entity} {changed} {send} {status} />
```
-->

<script lang="ts">
  import { isLocalizedString } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { entityDescriptorOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { isRequiredNameMissing } from '#lib/contestant/utils/nameRule.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { EntityProfileFields } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';
  import type { EntityProfileFieldValues } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import type { EntityFieldsFormProps } from './EntityFieldsForm.type';

  let { entity, changed = false, send, status, ...restProps }: EntityFieldsFormProps = $props();

  // `t`, `locales` and `commands` are stable references.
  const { t, locales, commands } = getAdminContext();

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

  /** The portrait or logo as shown, with its `file` once another is chosen. */
  let image = $state.raw<ImageWithFile | { url: string } | null>(
    untrack(() => (entity.imageUrl ? { url: entity.imageUrl } : null))
  );
  const imageFile = $derived(image && 'file' in image ? image.file : undefined);

  const saved = untrack(() => JSON.stringify(payloadValues()));
  const dirty = $derived(!!imageFile || JSON.stringify(payloadValues()) !== saved);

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

  /** The text of each locale the project offers, empty for one without. */
  function textsOf(value: LocalizedString = {}): Record<string, string> {
    return Object.fromEntries(locales.map((code) => [code, Object.hasOwn(value, code) ? value[code] : '']));
  }

  function payloadValues() {
    const { text, byLocale } = values;
    return {
      ...(entity.entityType === 'candidate'
        ? { first_name: text.firstName ?? '', last_name: text.lastName ?? '' }
        : { name: textsOf(byLocale.name) }),
      short_name: textsOf(byLocale.shortName)
    };
  }

  function save(): ReturnType<typeof commands.saveRow> {
    return commands.saveRow({
      collection: CONTESTANTS[entity.entityType].name,
      id: entity.id,
      expectedVersion: entity.version,
      values: payloadValues(),
      ...(imageFile && { image: imageFile })
    });
  }
</script>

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

<form
  method="POST"
  use:commandForm={send('saveNames', save)}
  {...concatClass(restProps, 'gap-md flex flex-col')}
  data-testid="admin-contestant-fields-form">
  <EntityProfileFields
    type={entity.entityType}
    {values}
    nameEditable
    onNameChange={handleNameChange}
    image={{ value: image, onChange: (value) => (image = value as ImageWithFile | null) }}
    testIdPrefix={TEST_ID_PREFIX} />

  {#if entity.entityType === 'candidate'}
    <Input
      type="text-multilingual"
      id="{uid}-short-name"
      label={t('common.shortName')}
      value={values.byLocale.shortName}
      multilingualInfo=""
      containerProps={{ 'data-testid': `${TEST_ID_PREFIX}profile-short-name` }}
      onChange={(value) => handleNameChange('shortName', value)} />
  {/if}

  <FormActions
    submitLabel={t(changed ? 'adminApp.contestants.actions.saveAgain' : 'adminApp.contestants.actions.save')}
    submitDisabled={missingFields.length > 0}
    submitDisabledReasonId={missingFields.length > 0 ? `${uid}-name-missing` : undefined}
    onDisabledPress={focusMissingField}
    {dirty}
    {status}
    statusLive={false}
    messages={missingFields.length > 0 || changed ? messages : undefined}
    submitTestId="admin-contestant-fields-save"
    statusTestId="admin-contestant-fields-status" />
</form>
