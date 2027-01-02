<!--
@component The dialog in which the image of an `image` input is cropped, turned and, for a logo, freed of its background colour. Nothing is changed before "Use the image" is pressed.

Internal to the `input` package — not exported from its barrel.

### Properties

See `ImageEditor.type.ts`.

### Bindable functions

- `open`: loads the image and opens the dialog with the edits so far.

### Accessibility

- The part kept is moved and sized with the pointer, and each corner is a button that the arrow keys move, by a tenth with Shift.
- A polite live region tells the size of the part kept after a corner is moved with the keys, and that the image was turned.
- The colour to take away is found along the edges, and is shown in a colour field, where another is typed or picked with the platform's colour picker. Pressing a colour in the image chooses it too, with a pointer only: the layer that takes the press is not in the tab order and ignores a key press.
- "Choose another colour" is a toggle button whose text stays the same; what to do while it is pressed is told in a sentence below it.
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import {
    colorOf,
    contentCrop,
    DEFAULT_TOLERANCE,
    edgeColor,
    hexOf,
    loadImage,
    NO_EDITS,
    PREVIEW_SIDE,
    removeBackground,
    turnedImage,
    turnLeft,
    WHOLE_IMAGE
  } from './imageEdits';
  import Input from '../Input.svelte';
  import { createLiveAnnouncer } from '../liveAnnouncer.svelte';
  import type { ImageEditorProps } from './ImageEditor.type';
  import type { ImageBackground, ImageColor, ImageCrop, ImageEdits } from './imageEdits';

  type Side = { x: 'left' | 'right'; y: 'top' | 'bottom' };

  let { source, edits, background = false, onDone }: ImageEditorProps = $props();

  const { t } = getComponentContext();
  const announcer = createLiveAnnouncer();

  const CORNERS: ReadonlyArray<Side> = [
    { x: 'left', y: 'top' },
    { x: 'right', y: 'top' },
    { x: 'left', y: 'bottom' },
    { x: 'right', y: 'bottom' }
  ];
  /** The smallest share of a side that is kept. */
  const LEAST = 0.05;
  const ARROWS: Record<string, [number, number] | undefined> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1]
  };

  const uid = $props.id();
  let modal: Modal | undefined = $state();
  let image = $state.raw<HTMLImageElement>();
  let draft = $state<ImageEdits>(structuredClone(NO_EDITS));
  let canvas: HTMLCanvasElement | undefined = $state();
  /** Whether the next press in the image chooses the colour to take away. */
  let picking = $state(false);
  /** The colour found along the edges, for a background not chosen by hand. */
  let found: ImageColor = [255, 255, 255];

  const cropped = $derived(draft.crop.w < 1 || draft.crop.h < 1);

  /** Load the image and open the dialog with the edits so far. */
  export async function open(): Promise<void> {
    draft = structuredClone($state.snapshot(edits));
    picking = false;
    image = await loadImage(source);
    found = edgeColor(turnedImage(image, 0, PREVIEW_SIDE / 2));
    modal?.openModal();
  }

  $effect(() => {
    if (!canvas || !image) return;
    const turned = turnedImage(image, draft.turns, PREVIEW_SIDE);
    if (draft.background) removeBackground(turned, $state.snapshot(draft.background));
    canvas.width = turned.width;
    canvas.height = turned.height;
    canvas.getContext('2d')!.drawImage(turned, 0, 0);
  });

  function defaultBackground(): ImageBackground {
    return { color: found, tolerance: DEFAULT_TOLERANCE, enclosed: false };
  }

  function turn(): void {
    draft = turnLeft($state.snapshot(draft));
    announcer.announce(t('components.input.imageEditor.turned'));
  }

  function trim(): void {
    if (image)
      draft.crop = contentCrop(turnedImage(image, draft.turns, PREVIEW_SIDE), draft.background ?? defaultBackground());
  }

  function within(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
  }

  /** Move the part kept, or one corner of it, by shares of the image's sides. */
  function move(side: Side | undefined, start: ImageCrop, dx: number, dy: number): void {
    if (!side) {
      draft.crop = { ...start, x: within(start.x + dx, 0, 1 - start.w), y: within(start.y + dy, 0, 1 - start.h) };
      return;
    }
    let [left, top, right, bottom] = [start.x, start.y, start.x + start.w, start.y + start.h];
    if (side.x === 'left') left = within(left + dx, 0, right - LEAST);
    else right = within(right + dx, left + LEAST, 1);
    if (side.y === 'top') top = within(top + dy, 0, bottom - LEAST);
    else bottom = within(bottom + dy, top + LEAST, 1);
    draft.crop = { x: left, y: top, w: right - left, h: bottom - top };
  }

  function drag(event: PointerEvent & { currentTarget: HTMLElement }, side?: Side): void {
    if (!canvas) return;
    event.preventDefault();
    event.stopPropagation();
    const node = event.currentTarget;
    const start = $state.snapshot(draft.crop);
    const { width, height } = canvas.getBoundingClientRect();
    function follow(moved: PointerEvent): void {
      move(side, start, (moved.clientX - event.clientX) / width, (moved.clientY - event.clientY) / height);
    }
    node.setPointerCapture(event.pointerId);
    node.addEventListener('pointermove', follow);
    for (const end of ['pointerup', 'pointercancel'])
      node.addEventListener(end, () => node.removeEventListener('pointermove', follow), { once: true });
  }

  function handleKey(event: KeyboardEvent, side: Side): void {
    const by = ARROWS[event.key];
    if (!by) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.01;
    move(side, $state.snapshot(draft.crop), by[0] * step, by[1] * step);
    announcer.announce(
      t('components.input.imageEditor.keptPart', {
        width: Math.round(draft.crop.w * 100),
        height: Math.round(draft.crop.h * 100)
      })
    );
  }

  /** Choose the colour pressed in the image. A key press, whose `detail` is 0, names no place in it. */
  function pick(event: MouseEvent): void {
    if (event.detail === 0 || !canvas || !image || !draft.background) return;
    const box = canvas.getBoundingClientRect();
    const turned = turnedImage(image, draft.turns, PREVIEW_SIDE);
    const [r, g, b] = turned
      .getContext('2d')!
      .getImageData(
        ((event.clientX - box.left) / box.width) * turned.width,
        ((event.clientY - box.top) / box.height) * turned.height,
        1,
        1
      ).data;
    draft.background = { ...draft.background, color: [r, g, b] };
    picking = false;
  }

  function finish(): void {
    onDone($state.snapshot(draft));
    modal?.closeModal();
  }
</script>

<Modal bind:this={modal} title={t('components.input.imageEditor.editTitle')} data-testid="input-image-editor">
  <div class="gap-md flex flex-col">
    <div class="bg-base-200 p-md grid place-items-center rounded-lg">
      <div
        class="relative overflow-hidden bg-[repeating-conic-gradient(var(--color-base-300)_0_25%,var(--color-base-100)_0_50%)] bg-[length:16px_16px] leading-[0]">
        <div role="img" aria-label={t('components.input.imageEditor.canvas')}>
          <canvas bind:this={canvas} class="block max-h-[42dvh] max-w-full" data-testid="input-image-editor-canvas"
          ></canvas>
        </div>
        {#if picking}
          <button
            type="button"
            class="absolute inset-0 cursor-crosshair"
            tabindex="-1"
            aria-label={t('components.input.imageEditor.pickColor')}
            onclick={pick}></button>
        {:else}
          <div
            class="outline-primary absolute cursor-move touch-none shadow-[0_0_0_100vmax_#0007] outline-2 -outline-offset-2"
            style:left="{draft.crop.x * 100}%"
            style:top="{draft.crop.y * 100}%"
            style:width="{draft.crop.w * 100}%"
            style:height="{draft.crop.h * 100}%"
            onpointerdown={(event) => drag(event)}
            role="presentation"
            data-testid="input-image-editor-crop">
            {#each CORNERS as side (side.x + side.y)}
              <button
                type="button"
                class={[
                  'border-primary focus-visible:bg-primary/35 absolute size-32 touch-none border-0',
                  side.x === 'left' ? 'border-l-xl left-0' : 'border-r-xl right-0',
                  side.y === 'top' ? 'border-t-xl top-0' : 'border-b-xl bottom-0',
                  (side.x === 'left') === (side.y === 'top') ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                ]}
                aria-label={t(`components.input.imageEditor.corner.${side.y}${side.x === 'left' ? 'Left' : 'Right'}`)}
                aria-describedby="{uid}-keys"
                onpointerdown={(event) => drag(event, side)}
                onkeydown={(event) => handleKey(event, side)}
                data-testid="input-image-editor-corner-{side.y}-{side.x}"></button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
    <p id="{uid}-keys" class="small-info">{t('components.input.imageEditor.cropHint')}</p>
    <p class="sr-only" aria-live="polite">{announcer.message}</p>
    <div class="flex flex-wrap">
      <Button
        type="button"
        icon="turnLeft"
        iconPos="start"
        text={t('components.input.imageEditor.turn')}
        onclick={turn}
        data-testid="input-image-editor-turn" />
      <Button
        type="button"
        icon="crop"
        iconPos="start"
        text={t('components.input.imageEditor.trim')}
        onclick={trim}
        data-testid="input-image-editor-trim" />
      {#if cropped}
        <Button
          type="button"
          text={t('components.input.imageEditor.whole')}
          onclick={() => (draft.crop = { ...WHOLE_IMAGE })}
          data-testid="input-image-editor-whole" />
      {/if}
    </div>
    {#if background}
      <div class="gap-sm flex flex-col">
        <Input
          type="boolean"
          label={t('components.input.imageEditor.removeBackground')}
          value={!!draft.background}
          onChange={(value) => {
            draft.background = value ? defaultBackground() : undefined;
            picking = false;
          }}
          data-testid="input-image-editor-background" />
        {#if draft.background}
          <Input
            type="color"
            label={t('components.input.imageEditor.color')}
            value={hexOf(draft.background.color)}
            onChange={(value) => {
              if (draft.background && typeof value === 'string' && value) draft.background.color = colorOf(value);
            }}
            data-testid="input-image-editor-color" />
          <Button
            type="button"
            text={t('components.input.imageEditor.otherColor')}
            aria-pressed={picking}
            onclick={() => (picking = !picking)}
            data-testid="input-image-editor-pick" />
          {#if picking}
            <p class="small-info">{t('components.input.imageEditor.pressColor')}</p>
          {/if}
          <div class="gap-xs flex w-full min-w-0 flex-col">
            <label for="{uid}-tolerance" class="font-bold">{t('components.input.imageEditor.tolerance')}</label>
            <input
              id="{uid}-tolerance"
              type="range"
              class="range range-primary vaa-range-line h-touch w-full cursor-pointer"
              min="2"
              max="60"
              bind:value={draft.background.tolerance}
              data-testid="input-image-editor-tolerance" />
          </div>
          <Input
            type="boolean"
            label={t('components.input.imageEditor.enclosed')}
            value={draft.background.enclosed}
            onChange={(value) => {
              if (draft.background) draft.background.enclosed = !!value;
            }}
            data-testid="input-image-editor-enclosed" />
        {/if}
      </div>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      <Button
        type="button"
        variant="main"
        text={t('components.input.imageEditor.use')}
        onclick={finish}
        data-testid="input-image-editor-use" />
      <Button
        type="button"
        color="warning"
        text={t('common.cancel')}
        onclick={() => modal?.closeModal()}
        data-testid="input-image-editor-cancel" />
    </div>
  {/snippet}
</Modal>
