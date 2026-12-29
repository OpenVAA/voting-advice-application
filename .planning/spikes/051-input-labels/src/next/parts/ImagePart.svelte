<!--
@component The image file input `Input` renders for its `image` kind: a hidden file input, a button that opens the file dialog, a preview of the current image, and before that button any control the caller gives.

The button is the control a user operates, so it is named by the label followed by its own text, and names `describedBy` in its `aria-describedby`, as the file input does. The preview has an empty `alt`, because the label already names the button. The file input is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `ImagePart.type.ts`.

### Callbacks
- `onChange`: triggered when a file is chosen, with the originating change event.
-->

<script lang="ts">
  import { isImage } from '@openvaa/data';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ModalContainer } from '#lib/components/modal/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { tightButtonClass } from '../shared';
  import type { ImagePartProps } from './ImagePart.type';

  let {
    id,
    label,
    value,
    isLoading,
    disabled,
    describedBy,
    invalid,
    action,
    accept = 'image/jpeg, image/png, image/gif',
    fit = 'cover',
    name,
    form,
    onChange
  }: ImagePartProps = $props();

  const { t } = getComponentContext();

  /**
   * Gets the url of the image.
   */
  function getImageUrl(value: unknown): string {
    return isImage(value) ? value.url : '';
  }

  const url = $derived(getImageUrl(value));

  ////////////////////////////////////////////////////////////////////
  // Keyboard navigation
  ////////////////////////////////////////////////////////////////////

  /** The input is hidden and triggered when the image preview or custom button is pressed */
  let fileInput: HTMLInputElement | undefined = $state();


  let lightbox: ModalContainer | undefined = $state();
</script>

<div class="flex items-center">
  <!-- The picture opens larger, also in a locked field. An empty field has only a dotted outline. -->
  {#if url && !isLoading}
    <button
      type="button"
      class="me-4 h-60 w-60 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-[var(--inputBgColor)] vaa-control-edge focus-visible:outline-2 focus-visible:outline-offset-2"
      aria-label="{label}: open larger"
      aria-haspopup="dialog"
      data-testid="input-image-open"
      onclick={() => lightbox?.openModal()}>
      <img
        src={url}
        alt=""
        data-testid="input-image-preview"
        class="h-full w-full"
        class:object-cover={fit === 'cover'}
        class:object-contain={fit === 'contain'} />
    </button>
    <!-- Its own backdrop button: the one of `ModalContainer` has no type and would submit a form around the field -->
    <ModalContainer bind:this={lightbox} title={label} closeOnBackdropClick={false}>
      <div class="relative z-1">
        <img src={url} alt={label} class="max-h-[85dvh] max-w-[92vw] rounded-lg object-contain" />
        <Button
          type="button"
          variant="icon"
          icon="close"
          class={cn(tightButtonClass, 'bg-base-100 !absolute end-8 top-8 rounded-full')}
          text={t('common.closeDialog')}
          onclick={() => lightbox?.closeModal()} />
      </div>
      <button type="button" class="absolute inset-0 cursor-zoom-out" tabindex="-1" aria-hidden="true" data-testid="input-image-backdrop" onclick={() => lightbox?.closeModal()}></button>
    </ModalContainer>
  {:else}
    <div class="me-4 flex h-60 w-60 shrink-0 items-center justify-center rounded-lg border-2 border-dotted border-[var(--control-edge-color)]">
      {#if isLoading}<Loading inline />{/if}
    </div>
  {/if}
  {#if !disabled}
    <Button
      type="button"
      variant={url ? 'icon' : 'normal'}
      icon={url ? 'sync' : 'photo'}
      iconPos="left"
      class={url ? tightButtonClass : '!w-auto px-sm'}
      id="{id}-image-label"
      data-testid="input-image-upload"
      aria-labelledby="{id}-label {id}-image-label"
      aria-describedby={describedBy}
      text={url ? t('components.input.changeImage') : t('components.input.addImage')}
      onclick={() => fileInput?.click()} />
    <div class="flex [&_button]:w-touch [&_button]:justify-center [&_button]:px-0">{@render action?.()}</div>
  {:else if !url}
    <span id="{id}-image-label" class="text-secondary px-sm">{t('components.input.noImage')}</span>
  {/if}
  <input
    bind:this={fileInput}
    type="file"
    {id}
    data-testid="input-image-file"
    aria-labelledby="{id}-label"
    aria-describedby={describedBy}
    aria-invalid={invalid ? 'true' : undefined}
    {disabled}
    {name}
    {form}
    class="hidden"
    onchange={(e) => onChange?.(e)}
    {accept} />
</div>
