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
  import { Icon } from '#lib/components/icon/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import { iconBadgeClass, inputAndIconContainerClass, inputContainerClass, inputLabelClass } from '../shared';
  import type { ImagePartProps } from './ImagePart.type';

  let {
    id,
    label,
    value,
    isLoading,
    disabled,
    locked,
    showRequired,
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

  /**
   * Open the file dialog when the label or image label when `Space` or `Enter` is pressed.
   */
  function handleFileInputLabelKeydown(event: KeyboardEvent): void {
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault(); // Prevent default behavior (e.g., scrolling the page)
    fileInput?.click();
  }
</script>

<!-- The button's text stays on one line and the label wraps beside it. Where the label at its minimum width does not fit beside the button, the button goes to a line below the label. -->
<div class="{inputContainerClass} vaa-group-join-item flex-wrap">
  <!-- svelte-warning: accepted — the label names the upload button through the button's aria-labelledby rather than through `for`. -->
  <!-- svelte-ignore a11y_label_has_associated_control -->
  <label id="{id}-label" class="{inputLabelClass} flex-[1_1_4rem]">{label}</label>
  <div class={cn(inputAndIconContainerClass, 'ms-auto flex-none')}>
    {@render action?.()}
    <button
      type="button"
      id="{id}-image-label"
      data-testid="input-image-upload"
      aria-labelledby="{id}-label {id}-image-label"
      aria-describedby={describedBy}
      class="text-primary flex h-60 justify-stretch"
      class:cursor-pointer={!disabled}
      {disabled}
      onclick={() => fileInput?.click()}
      onkeydown={handleFileInputLabelKeydown}>
      {#if isLoading}
        <Loading inline />
      {:else if url}
        <div class="flex w-60 items-center justify-center overflow-hidden {locked ? 'mr-8' : '-mr-8'}">
          <img
            src={url}
            alt=""
            data-testid="input-image-preview"
            class="h-full w-full"
            class:object-cover={fit === 'cover'}
            class:object-contain={fit === 'contain'}
            class:rounded-r-lg={!locked} />
        </div>
        <span class="sr-only">{t('components.input.changeImage')}</span>
      {:else if !disabled}
        <div class="gap-sm flex items-center whitespace-nowrap">
          {t('components.input.addImage')}
          <Icon name="photo" />
        </div>
      {:else}
        <div class="text-secondary me-8 flex items-center whitespace-nowrap">
          {t('components.input.noImage')}
        </div>
      {/if}
    </button>
    <!-- bind: keep — fileInput is $state(); single ref read in event handlers -->
    <input
      bind:this={fileInput}
      type="file"
      {id}
      data-testid="input-image-file"
      aria-labelledby="{id}-label {id}-image-label"
      aria-describedby={describedBy}
      aria-invalid={invalid ? 'true' : undefined}
      {disabled}
      {name}
      {form}
      class="hidden"
      onchange={(e) => onChange?.(e)}
      {accept} />
    {#if showRequired}
      <div class="text-warning">
        <Icon name="required" class={iconBadgeClass} /><span class="sr-only">{t('common.required')}</span>
      </div>
    {/if}
    {#if locked}
      <div class="text-secondary">
        <Icon name="locked" class={iconBadgeClass} /><span class="sr-only">{t('common.locked')}</span>
      </div>
    {/if}
  </div>
</div>
