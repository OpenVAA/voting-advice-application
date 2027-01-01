<!--
@component The dialog in which the picture of an `image` input is cropped, turned and, for a logo, freed of its background colour. Nothing is changed before "Use the picture" is pressed.

Internal to the `input` package — not exported from its barrel.

### Properties

See `PictureEditor.type.ts`.

### Bindable functions

- `open`: loads the picture and opens the dialog with the edits so far.

### Accessibility

- The part kept is moved and sized with the pointer, and each corner is a button that the arrow keys move, by a tenth with Shift.
- The colour to take away is found along the edges, so the background goes without the pointer; another colour is chosen by pressing it in the picture.
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import {
    contentCrop,
    cutOut,
    DEFAULT_CUT_REACH,
    edgeColor,
    loadPicture,
    NO_EDITS,
    PREVIEW_SIDE,
    turnedPicture,
    turnLeft,
    WHOLE_PICTURE
  } from './picture';
  import Input from '../Input.svelte';
  import type { PictureColor, PictureCrop, PictureCut, PictureEdits } from './picture';
  import type { PictureEditorProps } from './PictureEditor.type';

  type Side = { x: 'left' | 'right'; y: 'top' | 'bottom' };

  let { source, edits, background = false, onDone }: PictureEditorProps = $props();

  const { t } = getComponentContext();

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
  let draft = $state<PictureEdits>(structuredClone(NO_EDITS));
  let canvas: HTMLCanvasElement | undefined = $state();
  /** Whether the next press in the picture chooses the colour to take away. */
  let picking = $state(false);
  /** The colour found along the edges, for a background not chosen by hand. */
  let found: PictureColor = [255, 255, 255];

  const cropped = $derived(draft.crop.w < 1 || draft.crop.h < 1);

  /** Load the picture and open the dialog with the edits so far. */
  export async function open(): Promise<void> {
    draft = structuredClone($state.snapshot(edits));
    picking = false;
    image = await loadPicture(source);
    found = edgeColor(turnedPicture(image, 0, PREVIEW_SIDE / 2));
    modal?.openModal();
  }

  $effect(() => {
    if (!canvas || !image) return;
    const picture = turnedPicture(image, draft.turns, PREVIEW_SIDE);
    if (draft.cut) cutOut(picture, $state.snapshot(draft.cut));
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext('2d')!.drawImage(picture, 0, 0);
  });

  function defaultCut(): PictureCut {
    return { color: found, reach: DEFAULT_CUT_REACH, inside: false };
  }

  function turn(): void {
    draft = turnLeft($state.snapshot(draft));
  }

  function trim(): void {
    if (image) draft.crop = contentCrop(turnedPicture(image, draft.turns, PREVIEW_SIDE), draft.cut ?? defaultCut());
  }

  function within(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
  }

  /** Move the part kept, or one corner of it, by shares of the picture's sides. */
  function move(side: Side | undefined, start: PictureCrop, dx: number, dy: number): void {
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
  }

  function pick(event: MouseEvent): void {
    if (!canvas || !image || !draft.cut) return;
    const box = canvas.getBoundingClientRect();
    const picture = turnedPicture(image, draft.turns, PREVIEW_SIDE);
    const [r, g, b] = picture
      .getContext('2d')!
      .getImageData(
        ((event.clientX - box.left) / box.width) * picture.width,
        ((event.clientY - box.top) / box.height) * picture.height,
        1,
        1
      ).data;
    draft.cut = { ...draft.cut, color: [r, g, b] };
    picking = false;
  }

  function finish(): void {
    onDone($state.snapshot(draft));
    modal?.closeModal();
  }
</script>

<Modal bind:this={modal} title={t('components.input.picture.editTitle')} data-testid="input-picture-editor">
  <div class="gap-md flex flex-col">
    <div class="bg-base-200 p-md grid place-items-center rounded-lg">
      <div
        class="relative overflow-hidden leading-[0]"
        style:background="repeating-conic-gradient(#d5d5d5 0 25%, #fff 0 50%) 0 0 / 16px 16px">
        <div role="img" aria-label={t('components.input.picture.canvas')}>
          <canvas bind:this={canvas} class="block max-h-[42dvh] max-w-full" data-testid="input-picture-canvas"></canvas>
        </div>
        {#if picking}
          <button
            type="button"
            class="absolute inset-0 cursor-crosshair"
            aria-label={t('components.input.picture.pickColor')}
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
            data-testid="input-picture-crop">
            {#each CORNERS as side (side.x + side.y)}
              <button
                type="button"
                class={[
                  'border-primary focus-visible:bg-primary/35 absolute h-[1.75rem] w-[1.75rem] touch-none border-0',
                  side.x === 'left' ? 'left-0 border-l-[6px]' : 'right-0 border-r-[6px]',
                  side.y === 'top' ? 'top-0 border-t-[6px]' : 'bottom-0 border-b-[6px]',
                  (side.x === 'left') === (side.y === 'top') ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                ]}
                aria-label={t(`components.input.picture.corner.${side.y}${side.x === 'left' ? 'Left' : 'Right'}`)}
                aria-describedby="{uid}-keys"
                onpointerdown={(event) => drag(event, side)}
                onkeydown={(event) => handleKey(event, side)}
                data-testid="input-picture-corner-{side.y}-{side.x}"></button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
    <p id="{uid}-keys" class="small-info">{t('components.input.picture.cropHint')}</p>
    <div class="flex flex-wrap">
      <Button
        type="button"
        icon="rotateLeft"
        iconPos="start"
        text={t('components.input.picture.turn')}
        onclick={turn}
        data-testid="input-picture-turn" />
      <Button
        type="button"
        icon="crop"
        iconPos="start"
        text={t('components.input.picture.trim')}
        onclick={trim}
        data-testid="input-picture-trim" />
      {#if cropped}
        <Button
          type="button"
          text={t('components.input.picture.whole')}
          onclick={() => (draft.crop = { ...WHOLE_PICTURE })}
          data-testid="input-picture-whole" />
      {/if}
    </div>
    {#if background}
      <div class="gap-sm flex flex-col">
        <Input
          type="boolean"
          label={t('components.input.picture.removeBackground')}
          value={!!draft.cut}
          onChange={(value) => {
            draft.cut = value ? defaultCut() : undefined;
            picking = false;
          }}
          data-testid="input-picture-background" />
        {#if draft.cut}
          <div class="gap-md flex items-center">
            <span
              class="border-secondary h-[2rem] w-[2rem] shrink-0 rounded-md border"
              style:background="rgb({draft.cut.color.join(' ')})"
              aria-hidden="true"></span>
            <Button
              type="button"
              text={t(picking ? 'components.input.picture.pressColor' : 'components.input.picture.otherColor')}
              aria-pressed={picking}
              onclick={() => (picking = !picking)}
              data-testid="input-picture-pick" />
          </div>
          <label class="gap-md min-h-touch flex items-center whitespace-nowrap">
            {t('components.input.picture.reach')}
            <input
              type="range"
              class="range range-primary range-sm"
              min="2"
              max="60"
              bind:value={draft.cut.reach}
              data-testid="input-picture-reach" />
          </label>
          <Input
            type="boolean"
            label={t('components.input.picture.inside')}
            value={draft.cut.inside}
            onChange={(value) => {
              if (draft.cut) draft.cut.inside = !!value;
            }}
            data-testid="input-picture-inside" />
        {/if}
      </div>
    {/if}
  </div>
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      <Button
        type="button"
        variant="main"
        text={t('components.input.picture.use')}
        onclick={finish}
        data-testid="input-picture-use" />
      <Button
        type="button"
        color="warning"
        text={t('common.cancel')}
        onclick={() => modal?.closeModal()}
        data-testid="input-picture-cancel" />
    </div>
  {/snippet}
</Modal>
