<!--@component

# Branding image field

One light or dark image of a branding form: an image input that previews the image in its own scheme, and for a stored image a Remove, which submits a hidden form of its own after a confirmation. Used by `ImageSlotForm` and `PartnerLogoForm`.

- The input belongs to the save form through its `form` attribute, so the removal form sits beside it without submitting it.
- A chosen file stays until the stored address changes; the input is then drawn afresh, empty, over the new image.
- Remove stays in the Tab order while `blockedReasonId` is given, blocked and described by that box.

### Properties

- `scheme`: the scheme the image is for, in which its box is painted.
- `label`: the label of the image input.
- `id`: the id of the image input. Its button, which takes focus, has it with `-image-label` appended.
- `name`: the name the chosen file is posted under.
- `form`: the id of the save form.
- `url`: the address of the stored image, or `null`.
- `accept`: the file types the input takes.
- `maxFilesize`: the largest file the input takes, in bytes.
- `sizeText`: the sentence on the size limits.
- `required`: whether an image must be chosen. Default: `false`
- `needsLight`: whether the image waits for its light one, which disables the input and says why. Default: `false`
- `blockedReasonId`: the id of the box saying why the image cannot be removed.
- `error`: the error shown at the input.
- `describedBy`: the ids of further texts that describe the input.
- `onChange`: called with the chosen image.
- `testId`: the test id of the image input's container.
- `removal`: the removal's form action, hidden fields, texts, test id and enhance callback. Default: `undefined`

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
  needsLight={!current.url}
  testId="branding-image-file-dark" />
```
-->

<script lang="ts">
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { enhance } from '$app/forms';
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
    needsLight = false,
    blockedReasonId,
    error,
    describedBy,
    onChange,
    testId,
    removal
  }: BrandingImageFieldProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  /** The stored address, compared by value: reloaded data with the same address must not give `Input` a new `value`, which would replace the chosen image. */
  const storedUrl = $derived(url);
  const value = $derived(storedUrl ? { url: storedUrl } : null);

  let removeForm = $state<HTMLFormElement | undefined>();
</script>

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
      imageInfo={needsLight ? `${t('adminApp.branding.images.darkNeedsLight')} ${sizeText}` : sizeText}
      {required}
      disabled={needsLight}
      {error}
      aria-describedby={describedBy}
      {onChange}
      containerProps={{ 'data-testid': testId }} />
  {/key}
  {#if removal}
    {#if storedUrl}
      <ButtonWithConfirmation
        variant="secondary"
        color="warning"
        icon="trash"
        text={removal.text}
        modalTitle={removal.question}
        confirmLabel={removal.confirmLabel}
        disabled={!!blockedReasonId}
        disabledReasonId={blockedReasonId}
        onConfirm={() => removeForm?.requestSubmit()}
        class="w-auto max-w-full self-start"
        data-testid={removal.testId} />
    {/if}
    <!-- The form holds no button: the confirmation outside it submits it. It stays when the image is gone, so the caller can still tell where the removal came from. -->
    <form method="POST" action={removal.action} use:enhance={removal.submit} bind:this={removeForm} class="hidden">
      {#each Object.entries(removal.fields) as [field, fieldValue] (field)}
        <input type="hidden" name={field} value={fieldValue} />
      {/each}
    </form>
  {/if}
</div>
