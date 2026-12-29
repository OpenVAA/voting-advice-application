<!--@component

# Branding image field

One light or dark image of a branding form: an image input that previews the image in its own scheme, and for a stored image a Remove, which submits a hidden form of its own after a confirmation. Used by `ImageSlotForm`, `PartnerLogoForm` and `BrandingLocaleImages`.

- The input belongs to the save form through its `form` attribute, so the removal form sits beside it without submitting it.
- A chosen file stays until the stored address changes; the input is then drawn afresh, empty, over the new image.
- Remove stays in the Tab order while `blockedReasonId` is given, blocked and described by that box.

### Properties

- `scheme`: the scheme the image is for, in which its box is painted.
- `label`: the label of the image input.
- `id`: the id of the image input. Its button, which takes focus, has it with `-image-label` appended.
- `name`: the name the chosen file is sent under.
- `form`: the id of the save form.
- `url`: the address of the stored image, or `null`.
- `accept`: the file types the input takes.
- `maxFilesize`: the largest file the input takes, in bytes.
- `sizeText`: the sentence on the size limits.
- `required`: whether an image must be chosen. Default: `false`
- `needsImage`: the sentence naming the image that has to be added first. While given, the input is disabled and described by it. Default: `undefined`
- `blockedReasonId`: the id of the box saying why the image cannot be removed.
- `error`: the error shown at the input.
- `describedBy`: the ids of further texts that describe the input.
- `onChange`: called with the chosen image.
- `testId`: the test id of the image input's container.
- `removal`: the removal's texts and test id, and how its form calls the Command. Default: `undefined`

### Usage

```tsx
<BrandingImageField
  scheme="dark"
  label={t('adminApp.branding.images.dark')}
  id="{uid}-dark"
  name="dark"
  form={formId}
  url={current.urlDark}
  {accept}
  {maxFilesize}
  {sizeText}
  needsImage={current.url ? undefined : t('adminApp.branding.images.darkNeedsLight')}
  testId="branding-image-file-dark" />
```
-->

<script lang="ts">
  import { commandForm } from '#lib/commands/index.ts';
  import { TIGHT_BUTTON_CLASS } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import type { BrandingImageFieldProps } from './BrandingImageField.type';

  let {
    scheme,
    label,
    id,
    name,
    form,
    url,
    accept,
    maxFilesize,
    sizeText,
    required = false,
    needsImage,
    blockedReasonId,
    error,
    describedBy,
    onChange,
    testId,
    removal
  }: BrandingImageFieldProps = $props();

  /** The stored address, compared by value: reloaded data with the same address must not give `Input` a new `value`, which would replace the chosen image. */
  const storedUrl = $derived(url);
  const value = $derived(storedUrl ? { url: storedUrl } : null);

  let removeForm = $state<HTMLFormElement | undefined>();
</script>

{#snippet removeAction()}
  {#if removal && storedUrl}
    <ButtonWithConfirmation
      variant="icon"
      color="warning"
      icon="trash"
      text={removal.text}
      modalTitle={removal.question}
      confirmLabel={removal.confirmLabel}
      disabled={!!blockedReasonId}
      disabledReasonId={blockedReasonId}
      onConfirm={() => removeForm?.requestSubmit()}
      class={TIGHT_BUTTON_CLASS}
      data-testid={removal.testId} />
  {/if}
{/snippet}

<!-- Each image is previewed in its own scheme, whatever the editor's, so a light logo meant for the dark scheme stays visible. -->
<div class="gap-sm p-md flex flex-col rounded-lg" data-theme={scheme}>
  {#key storedUrl}
    <Input
      type="image"
      {id}
      {label}
      {value}
      {name}
      {form}
      {accept}
      imageFit="contain"
      {maxFilesize}
      imageInfo={needsImage ? `${needsImage} ${sizeText}` : sizeText}
      {required}
      disabled={!!needsImage}
      {error}
      aria-describedby={describedBy}
      {onChange}
      imageAction={removeAction}
      containerProps={{ 'data-testid': testId }} />
  {/key}
  {#if removal}
    <!-- The form holds no button: the confirmation outside it submits it. It stays when the image is gone, so the caller can still tell where the removal came from. -->
    <form
      method="POST"
      use:commandForm={removal.options}
      bind:this={removeForm}
      class="hidden"
      data-testid="{removal.testId}-form">
    </form>
  {/if}
</div>
