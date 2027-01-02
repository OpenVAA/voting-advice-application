<!--@component

The identity, image and colour fields of an entity's profile, as the Contestant App's profile page shows them. Every value comes in as a prop and every edit goes out through a callback, so the fields render wherever the app context is set, in the Contestant App and in the Admin App alike.

- The name fields are read from the descriptor of the entity's type: a candidate's first and last name as single-line fields, an organization's name and short name with a field for each locale. While `nameEditable` is `false` they are locked, show no help line and are not marked as required.
- The single-line name fields and the caller's `lockedRows` follow each other in one list.
- The image is rendered when `image` is passed, the colour when `color` is passed and the type is offered one.
- With `identityFrame` and `editableFrame`, the name fields and the image and colour are rendered inside the caller's elements; without them, inside one `<div>` of the component.

### Properties

- `type`: the entity type whose fields are rendered.
- `values`: the values the name fields show.
- `nameEditable`: whether the name fields can be edited.
- `requiredLocale`: the locale a required name held by locale needs an entry in. Default: the project's default locale.
- `nameNoteId`: the id of the element that describes the name fields.
- `onNameChange`: called with a name field's property and its new value.
- `color`: the colour field's value, callback and lock, and a callback told the field's inline error, which is set while the field holds an entry it refused and so did not hand on.
- `image`: the image field's value, callback, lock and a control after its upload button.
- `lockedRows`: further fields after the single-line name fields.
- `identityFrame`, `editableFrame`: the caller's elements around the two parts.
- `onShadedBg`: whether the fields are on a dark (`base-300`) background. Default: `false`
- `testIdPrefix`: a prefix added to every test id. Default: `''`
- Any valid attributes of a `<div>` element, given to the component's own `<div>` when no frame is passed.

### Usage

```tsx
<EntityProfileFields
  type="organization"
  values={{ text: {}, byLocale: { name: { en: 'Green Party' } } }}
  nameEditable
  onNameChange={(property, value) => (names[property] = value)}
  color={{ value: color, onChange: (value) => (color = value) }}
  testIdPrefix="admin-create-party-" />
```
-->

<script lang="ts">
  import { Input } from '#lib/components/input/index.ts';
  import { entityDescriptorOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { requiredNameLocale } from '#lib/contestant/utils/nameRule.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { ENTITY_IMAGE_MAX_BYTES } from './entityImageLimit';
  import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';
  import type { EntityProfileFieldsProps } from './EntityProfileFields.type';

  let {
    type,
    values,
    nameEditable,
    requiredLocale,
    nameNoteId,
    onNameChange,
    color,
    image,
    lockedRows,
    identityFrame,
    editableFrame,
    onShadedBg = false,
    testIdPrefix = '',
    ...restProps
  }: EntityProfileFieldsProps = $props();

  // `t` and `track` are stable references.
  const { t, track } = getAppContext();

  const uid = $props.id();

  const descriptor = $derived(entityDescriptorOf(type));

  /** The name fields with one field for each locale, which stand on their own, and those with a single line, which stand with the caller's rows. */
  const localizedNameFields = $derived(
    descriptor.identityFields.filter((field) => field.inputType === 'text-multilingual')
  );
  const singleLineNameFields = $derived(descriptor.identityFields.filter((field) => field.inputType === 'text'));

  /** The colour field's inline error, set while the field holds an entry it refused. */
  let colorError = $state<string | undefined>();

  // The caller is told the colour field's error whenever it changes.
  $effect(() => {
    color?.onErrorChange?.(colorError);
  });

  /** The colour field's texts, for a type that is offered one and a caller that passes it. */
  const colorTexts = $derived.by(() => {
    const field = descriptor.colorField;
    return color && field.offered ? { label: t(field.label), info: t(field.info) } : undefined;
  });

  function testId(id: string): string {
    return `${testIdPrefix}${id}`;
  }

  function textName(property: IdentityFieldDescriptor['property']): string | undefined {
    return property === 'firstName' || property === 'lastName' ? values.text[property] : undefined;
  }

  function localizedName(property: IdentityFieldDescriptor['property']): LocalizedString | undefined {
    return property === 'name' || property === 'shortName' ? values.byLocale[property] : undefined;
  }

  /** Whether a name field is marked as required: only while the names are editable, and only a field the descriptor requires. */
  function isRequired(field: IdentityFieldDescriptor): boolean {
    return nameEditable && field.required !== 'never';
  }

  function requiredLocaleOf(field: IdentityFieldDescriptor): string | undefined {
    return nameEditable && field.required === 'requiredLocale' ? (requiredLocale ?? requiredNameLocale()) : undefined;
  }
</script>

{#snippet identityFields()}
  <!-- Name fields with one field for each locale. The test id is on the container: on the control it would repeat on every locale's field. -->
  {#if localizedNameFields.length}
    <div class="gap-md mt-lg flex flex-col">
      {#each localizedNameFields as field (field.property)}
        <Input
          type="text-multilingual"
          id="{uid}-{field.property}"
          label={t(field.label)}
          value={localizedName(field.property)}
          info={nameEditable && field.info ? t(field.info) : undefined}
          multilingualInfo=""
          locked={!nameEditable}
          required={isRequired(field)}
          requiredLocale={requiredLocaleOf(field)}
          {onShadedBg}
          aria-describedby={nameNoteId}
          containerProps={{ 'data-testid': testId(field.testId) }}
          onChange={(value) => onNameChange(field.property, value)} />
      {/each}
    </div>
  {/if}

  {#if singleLineNameFields.length || lockedRows}
    <div class="gap-md mt-lg flex flex-col">
      {#each singleLineNameFields as field (field.property)}
        <Input
          type="text"
          id="{uid}-{field.property}"
          label={t(field.label)}
          value={textName(field.property)}
          locked={!nameEditable}
          required={isRequired(field)}
          {onShadedBg}
          aria-describedby={nameNoteId}
          autocomplete={field.autocomplete}
          data-testid={testId(field.testId)}
          onChange={(value) => onNameChange(field.property, value)} />
      {/each}
      {@render lockedRows?.()}
    </div>
  {/if}
{/snippet}

{#snippet editableFields()}
  <!-- Image upload: a candidate's portrait or an organization's logo, with the tools that turn and crop it, and for a logo take its background away. Its error surface is the Input's own, which carries the shared `input-error` test id; the container's test id tells this Input from the others on a page. The caller's control is in the thumbnail's row, after the upload button. -->
  {#if image}
    <Input
      type="image"
      id="{uid}-image"
      label={t(`common.entityImage.${type}`)}
      info={descriptor.imageInfo ? t(descriptor.imageInfo) : undefined}
      value={image.value}
      maxFilesize={ENTITY_IMAGE_MAX_BYTES}
      imageTools={type === 'candidate' ? 'crop' : 'crop-background'}
      onChange={image.onChange}
      onImageEdited={({ turns, crop, background }) =>
        track('picture_edited', {
          turned: turns % 4 !== 0,
          cropped: crop.w < 1 || crop.h < 1,
          backgroundRemoved: !!background
        })}
      locked={image.locked}
      {onShadedBg}
      containerProps={{ 'data-testid': testId('profile-image-upload') }}
      imageAction={image.action} />
  {/if}

  <!-- Colour. The value is the stored colour, which the field shows as it is and never the colours adjusted for display. The test id among the rest props lands on the hex field. -->
  {#if color && colorTexts}
    <Input
      type="color"
      id="{uid}-color"
      label={colorTexts.label}
      info={colorTexts.info}
      value={color.value}
      onChange={color.onChange}
      bind:error={colorError}
      locked={color.locked}
      {onShadedBg}
      containerProps={{ 'data-testid': testId('profile-color') }}
      data-testid={testId('profile-color-hex')} />
  {/if}
{/snippet}

{#if identityFrame || editableFrame}
  {#if identityFrame}{@render identityFrame(identityFields)}{:else}{@render identityFields()}{/if}
  {#if editableFrame}{@render editableFrame(editableFields)}{:else}{@render editableFields()}{/if}
{:else}
  <div {...concatClass(restProps, 'flex flex-col')}>
    {@render identityFields()}
    {#if image || colorTexts}
      <div class="gap-md mt-lg flex flex-col">
        {@render editableFields()}
      </div>
    {/if}
  </div>
{/if}
