<!--
@component The image file input `Input` renders for its `image` kind: a hidden file input, the current image, a button that opens the file dialog, the picture's tools and after them any control the caller gives. Pressing the image shows it large in a modal.

The button is the control a user operates, so it is named by the label followed by its own text, and names `describedBy` in its `aria-describedby`, as the file input does. With no image it shows its text; with one it is an icon button. The preview has an empty `alt`, because the label already names its button. The file input is marked `aria-invalid` while `invalid`. A polite live region tells that the picture was turned once the turn button's edit is drawn.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

A tool draws the picture anew from the file it came from, or from the stored image, so editing again does not make it worse. The drawn picture is put into the file input, so that a form posts it as it would a chosen file.

### Properties
See `ImagePart.type.ts`.

### Callbacks
- `onChange`: triggered when a file is chosen, with the originating change event.
-->

<script lang="ts">
  import { isImage } from '@openvaa/data';
  import { Button } from '#lib/components/button/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { ModalContainer } from '#lib/components/modal/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
  import { dataUrlOf, isUntouched, loadPicture, NO_EDITS, renderPicture, turnLeft } from '../picture/picture';
  import PictureEditor from '../picture/PictureEditor.svelte';
  import type { PictureEdits } from '../picture/picture';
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
    tools = [],
    onEdited,
    onEditFailed,
    accept = 'image/jpeg, image/png, image/gif',
    fit = 'cover',
    name,
    form,
    onChange
  }: ImagePartProps = $props();

  const { t } = getComponentContext();
  const announcer = createLiveAnnouncer();

  /**
   * Gets the url of the image.
   */
  function getImageUrl(value: unknown): string {
    return isImage(value) ? value.url : '';
  }

  const url = $derived(getImageUrl(value));

  /** Hidden, and opened by the button. */
  let fileInput: HTMLInputElement | undefined = $state();

  ////////////////////////////////////////////////////////////////////
  // The picture's tools
  ////////////////////////////////////////////////////////////////////

  /** The picture as it was chosen or is stored, which every edit is drawn from. */
  let source = $state.raw<{ url: string; file?: File } | null>(null);
  let edits = $state.raw<PictureEdits>(NO_EDITS);
  /** The address of the picture as a tool last drew it. A value with any other address is a new picture. */
  let drawn: string | undefined;
  let editing = $state(false);
  let editor: PictureEditor | undefined = $state();

  const hasEditor = $derived(tools.includes('crop') || tools.includes('background'));
  /** A drawing made of shapes is not edited, because the tools would make a picture of points of it. */
  const editable = $derived(!!source && !/^data:image\/svg|\.svg(\?|$)/i.test(source.url));

  $effect.pre(() => {
    if (url === drawn) return;
    drawn = url;
    edits = NO_EDITS;
    source = url ? { url, file: fileOf(value) } : null;
  });

  function fileOf(value: unknown): File | undefined {
    const file = (value as { file?: unknown } | null | undefined)?.file;
    return file instanceof File ? file : undefined;
  }

  /** The file type of the picture as it was chosen: the file's own, or the one its address tells. */
  function typeOf({ url, file }: { url: string; file?: File }): string {
    if (file) return file.type;
    return /^data:image\/jpeg|\.jpe?g(\?|$)/i.test(url) ? 'image/jpeg' : 'image/png';
  }

  /** Put a file into the file input, or empty it, so that a form posts what is shown. */
  function setFile(file: File | undefined): void {
    if (!fileInput || typeof DataTransfer === 'undefined') return;
    const transfer = new DataTransfer();
    if (file) transfer.items.add(file);
    fileInput.files = transfer.files;
  }

  async function turn(): Promise<void> {
    if (await applyEdits(turnLeft(edits))) announcer.announce(t('components.input.picture.turned'));
  }

  /**
   * Draw the picture with the edits and hand it on as the chosen file.
   * @returns Whether the edits were made.
   */
  async function applyEdits(next: PictureEdits): Promise<boolean> {
    if (!source || editing) return false;
    if (isUntouched(next)) {
      edits = NO_EDITS;
      drawn = source.url;
      setFile(source.file);
      onEdited?.(source);
      return true;
    }
    editing = true;
    try {
      const { blob, type } = await renderPicture(await loadPicture(source.url), next, typeOf(source));
      const name = (source.file?.name ?? 'image').replace(/\.[^.]*$/, '');
      const file = new File([blob], `${name}.${type === 'image/png' ? 'png' : 'jpg'}`, { type });
      const edited = await dataUrlOf(blob);
      edits = next;
      drawn = edited;
      setFile(file);
      onEdited?.({ url: edited, file });
      return true;
    } catch {
      onEditFailed?.();
      return false;
    } finally {
      editing = false;
    }
  }
  /** Shows the picture large. */
  let lightbox: ModalContainer | undefined = $state();
</script>

<div class="flex flex-wrap items-center">
  <!-- The picture opens larger, also in a locked field. An empty field has only a dotted outline. -->
  {#if url && !isLoading && !editing}
    <button
      type="button"
      class="vaa-control-edge me-4 h-60 w-60 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-[var(--inputBgColor)] focus-visible:outline-2 focus-visible:outline-offset-2"
      aria-labelledby="{id}-label {id}-image-open"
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
      <span id="{id}-image-open" class="sr-only">{t('components.input.openImage')}</span>
    </button>
    <ModalContainer bind:this={lightbox} title={label}>
      <div class="relative">
        <img src={url} alt={label} class="max-h-[85dvh] max-w-[92vw] rounded-lg object-contain" />
        <Button
          type="button"
          variant="icon"
          icon="close"
          tight
          class="bg-base-100 !absolute end-8 top-8 rounded-full"
          text={t('common.closeDialog')}
          onclick={() => lightbox?.closeModal()} />
      </div>
    </ModalContainer>
  {:else}
    <div
      class="me-4 flex h-60 w-60 shrink-0 items-center justify-center rounded-lg border-2 border-dotted border-[var(--control-edge-color)]">
      {#if isLoading || editing}<Loading inline />{/if}
    </div>
  {/if}
  {#if !disabled}
    <Button
      type="button"
      variant={url ? 'icon' : 'normal'}
      icon={url ? 'upload' : 'photo'}
      tight={!!url}
      class={url ? undefined : 'px-sm'}
      id="{id}-image-label"
      data-testid="input-image-upload"
      aria-labelledby="{id}-label {id}-image-label"
      aria-describedby={describedBy}
      text={url ? t('components.input.changeImage') : t('components.input.addImage')}
      onclick={() => fileInput?.click()} />
  {:else if !url}
    <span id="{id}-image-label" class="text-secondary px-sm">{t('components.input.noImage')}</span>
  {/if}
  {#if url && source && editable && !disabled}
    {#if tools.includes('rotate')}
      <Button
        type="button"
        variant="icon"
        icon="rotateLeft"
        tight
        disabled={editing}
        aria-labelledby="{id}-label {id}-image-turn"
        id="{id}-image-turn"
        text={t('components.input.picture.turnButton')}
        onclick={turn}
        data-testid="input-image-turn" />
    {/if}
    {#if hasEditor}
      <Button
        type="button"
        variant="icon"
        icon="crop"
        tight
        disabled={editing}
        aria-haspopup="dialog"
        aria-labelledby="{id}-label {id}-image-edit"
        id="{id}-image-edit"
        text={t(
          tools.includes('background')
            ? 'components.input.picture.editButtonBackground'
            : 'components.input.picture.editButton'
        )}
        onclick={() => editor?.open().catch(() => onEditFailed?.())}
        data-testid="input-image-edit" />
      <PictureEditor
        bind:this={editor}
        source={source.url}
        {edits}
        background={tools.includes('background')}
        onDone={applyEdits} />
    {/if}
  {/if}
  {@render action?.()}
  <p class="sr-only" aria-live="polite">{announcer.message}</p>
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
