<!--@component

# Image field

An image of an Admin form: the shared image `Input` with the stored or the chosen image, its tools, and Remove. The chosen file is posted with the form, so nothing is uploaded before the form is saved.

### Properties

- `label`: the text of the visible label.
- `name`: the name the chosen file is posted under; a removal is posted as `<name>.remove`.
- `url`: the address of the stored image.
- `hint`, `error`: shown below the control.
- `tools`: the tools offered for the picture. Default: `['rotate', 'crop']`
- `id`: the id of the file input.
- `onChange`: called when Remove is pressed.

### Usage

```tsx
<ImageField label={t('common.entityImage.organization')} name="image" url={imageUrl} onChange={() => editor?.refresh()} />
```
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MAX_IMAGE_BYTES, removalName } from '#lib/admin/imageUpload.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { Image } from '@openvaa/data';
  import type { ImageFieldProps } from './ImageField.type';

  const uid = $props.id();
  let {
    label,
    name,
    url,
    hint,
    error,
    tools = ['rotate', 'crop'],
    id = uid,
    onChange,
    'data-testid': testId
  }: ImageFieldProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  let image = $state.raw<Image | null>(untrack(() => (url ? { url } : null)));
  /** Raised to mount the input again, which is the one way to empty a file input that keeps its last file. */
  let mounted = $state(0);
  let problem = $derived(error);

  async function remove(): Promise<void> {
    image = null;
    problem = undefined;
    mounted += 1;
    await tick();
    document.getElementById(`${id}-image-label`)?.focus();
    onChange?.();
  }
</script>

{#snippet removeButton()}
  {#if image}
    <Button
      type="button"
      icon="trash"
      variant="icon"
      color="warning"
      tight
      text={t('adminApp.components.imageField.remove', { label })}
      onclick={remove}
      data-testid={testId && `${testId}-remove`} />
  {/if}
{/snippet}

<div data-testid={testId}>
  {#key mounted}
    <Input
      type="image"
      {id}
      {name}
      {label}
      info={hint}
      value={image}
      onChange={(value) => (image = (value as Image | null | undefined) ?? null)}
      bind:error={problem}
      maxFilesize={MAX_IMAGE_BYTES}
      imageTools={tools}
      imageAction={removeButton} />
  {/key}
  {#if url && !image}
    <input type="hidden" name={removalName(name)} value="true" />
  {/if}
</div>
