<!--@component The dialog that crops a picture, turns it and, for a logo, takes its background colour away. -->
<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { contentCrop, cutOut, edgeColor, load, turnCrop, turned, UNTOUCHED, WHOLE } from './picture';
  import type { Crop, Edits, RGB } from './picture';

  let { source, edits, background, onDone }: { source: string; edits: Edits; background: boolean; onDone: (edits: Edits) => void } = $props();
  const CORNERS = [['left', 'top'], ['right', 'top'], ['left', 'bottom'], ['right', 'bottom']] as const;
  const LEAST = 0.05;
  let dialog: AdminDialog | undefined = $state();
  let image = $state.raw<HTMLImageElement>();
  let draft = $state<Edits>(structuredClone(UNTOUCHED));
  let canvas: HTMLCanvasElement | undefined = $state();
  let picking = $state(false);
  /** The colour found along the edges, for a background not chosen by hand. */
  let found: RGB = [255, 255, 255];
  const css = (c: RGB) => `rgb(${c.join(' ')})`;
  const cropped = $derived(draft.crop.w < 1 || draft.crop.h < 1);

  export async function open() {
    draft = structuredClone($state.snapshot(edits)) as Edits;
    picking = false;
    image = await load(source);
    found = edgeColor(turned(image, 0, 400));
    dialog?.openModal();
  }
  $effect(() => {
    if (!canvas || !image) return;
    const picture = turned(image, draft.turns, 800);
    if (draft.cut) cutOut(picture, $state.snapshot(draft.cut) as NonNullable<Edits['cut']>);
    [canvas.width, canvas.height] = [picture.width, picture.height];
    canvas.getContext('2d')!.drawImage(picture, 0, 0);
  });
  const turn = () => Object.assign(draft, { turns: (draft.turns + 1) % 4, crop: turnCrop(draft.crop) });
  const trim = () => (draft.crop = contentCrop(turned(image!, draft.turns, 800), draft.cut ?? { color: found, reach: 12, inside: false }));

  function move(side: { x?: string; y?: string } | undefined, start: Crop, dx: number, dy: number) {
    const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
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
  function drag(e: PointerEvent & { currentTarget: HTMLElement }, x?: string, y?: string) {
    if (picking) return;
    e.preventDefault();
    e.stopPropagation();
    const node = e.currentTarget;
    const start = $state.snapshot(draft.crop);
    const { width, height } = canvas!.getBoundingClientRect();
    const follow = (m: PointerEvent) => move(x ? { x, y } : undefined, start, (m.clientX - e.clientX) / width, (m.clientY - e.clientY) / height);
    node.setPointerCapture(e.pointerId);
    node.addEventListener('pointermove', follow);
    for (const end of ['pointerup', 'pointercancel']) node.addEventListener(end, () => node.removeEventListener('pointermove', follow), { once: true });
  }
  function keys(e: KeyboardEvent, x: string, y: string) {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.01;
    move({ x, y }, $state.snapshot(draft.crop), by[0] * step, by[1] * step);
  }
  function pick(e: MouseEvent & { currentTarget: HTMLElement }) {
    const box = canvas!.getBoundingClientRect();
    const picture = turned(image!, draft.turns, 800);
    const [r, g, b] = picture.getContext('2d')!.getImageData(((e.clientX - box.left) / box.width) * picture.width, ((e.clientY - box.top) / box.height) * picture.height, 1, 1).data;
    draft.cut = { ...draft.cut!, color: [r, g, b] };
    picking = false;
  }
</script>

<AdminDialog bind:this={dialog} title="Edit the picture">
  <div class="editor">
    <div class="editor-stage">
      <div class="editor-picture">
        <canvas bind:this={canvas} aria-label="The picture being edited" role="img"></canvas>
        {#if picking}<button type="button" class="editor-pick" aria-label="Choose the colour to remove from the picture" onclick={pick}></button>
        {:else}
          <div class="editor-crop" style:left="{draft.crop.x * 100}%" style:top="{draft.crop.y * 100}%" style:width="{draft.crop.w * 100}%" style:height="{draft.crop.h * 100}%" onpointerdown={(e) => drag(e)} role="presentation">
            {#each CORNERS as [x, y] (x + y)}<button type="button" class="{x} {y}" aria-label="The {y} {x} corner. Move it with the arrow keys." onpointerdown={(e) => drag(e, x, y)} onkeydown={(e) => keys(e, x, y)}></button>{/each}
          </div>
        {/if}
      </div>
    </div>
    <div class="row">
      <button type="button" class="text-button" onclick={turn}>Turn to the right</button>
      <button type="button" class="text-button" onclick={trim}>Cut the empty edges</button>
      {#if cropped}<button type="button" class="text-button" onclick={() => (draft.crop = { ...WHOLE })}>Whole picture</button>{/if}
    </div>
    {#if background}
      <div class="editor-cut">
        <label class="editor-switch"><input type="checkbox" role="switch" class="toggle toggle-primary vaa-control-edge" checked={!!draft.cut} onchange={(e) => { draft.cut = e.currentTarget.checked ? { color: found, reach: 12, inside: false } : undefined; picking = false; }} />Remove the background</label>
        {#if draft.cut}
          <div class="row editor-color"><span class="swatch" style:background={css(draft.cut.color)} aria-hidden="true"></span><button type="button" class="text-button" aria-pressed={picking} onclick={() => (picking = !picking)}>{picking ? 'Press the colour in the picture' : 'Choose another colour'}</button></div>
          <label class="editor-reach">Similar colours<input type="range" class="range range-primary range-sm" min="2" max="60" bind:value={draft.cut.reach} /></label>
          <label class="editor-switch"><input type="checkbox" role="switch" class="toggle toggle-primary vaa-control-edge" bind:checked={draft.cut.inside} />Also inside the logo</label>
        {/if}
      </div>
    {/if}
  </div>
  {#snippet actions()}<div class="stacked">
    <Button variant="main" text="Use the picture" onclick={() => { onDone($state.snapshot(draft) as Edits); dialog?.closeModal(); }} />
    <Button text="Cancel" color="secondary" onclick={() => dialog?.closeModal()} />
  </div>{/snippet}
</AdminDialog>
