<!--@component The button over an app that the public cannot open now. It can be dragged anywhere and rests at the nearer side; the arrow keys and "Move to the other side" do the same. Opened, it says who sees the app and why the reader does. -->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { place } from './preview.svelte';
  import type { Snippet } from 'svelte';

  let { title, leave, children }: { title: string; /** What leads out of the preview. */ leave: { label: string; run: () => void }; children: Snippet } = $props();
  const id = $props.id();
  let open = $state(false);
  let button: HTMLButtonElement | undefined = $state();
  let drag = $state<{ dx: number; dy: number; x: number; y: number; moved: boolean }>();
  let dragged = false;

  const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max);
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    const box = button!.getBoundingClientRect();
    dragged = false;
    drag = { dx: e.clientX - box.left, dy: e.clientY - box.top, x: e.clientX, y: e.clientY, moved: false };
    button!.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
    if (moved) [drag, open] = [{ ...drag, x: e.clientX, y: e.clientY, moved }, false];
  }
  function up() {
    if (drag?.moved) {
      const box = button!.getBoundingClientRect();
      place.side = box.left + box.width / 2 < innerWidth / 2 ? 'start' : 'end';
      place.height = clamp((box.top - place.top) / (innerHeight - place.top - box.height), 1);
      dragged = true;
    }
    drag = undefined;
  }
  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      open = false;
      button?.focus();
    }
    if (e.target !== button || open) return;
    if (e.key === 'ArrowLeft') place.side = 'start';
    else if (e.key === 'ArrowRight') place.side = 'end';
    else if (e.key === 'ArrowUp') place.height = clamp(place.height - 0.1, 1);
    else if (e.key === 'ArrowDown') place.height = clamp(place.height + 0.1, 1);
    else return;
    e.preventDefault();
  }
  const where = $derived(drag?.moved ? `left:${clamp(drag.x - drag.dx, innerWidth - 60)}px;top:${clamp(drag.y - drag.dy, innerHeight - 44)}px` : `--height:${place.height}`);
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="preview {place.side}" class:low={place.height > 0.5} class:dragging={drag?.moved} style={where} aria-label="Preview" onkeydown={keydown}>
  <button bind:this={button} class="preview-button" aria-expanded={open} aria-controls={id} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => (drag = undefined)} onclick={() => { if (!dragged) open = !open; dragged = false; }}><Icon name="show" size="sm" />Preview</button>
  <div {id} class="preview-card" hidden={!open}>
    <h2>{title}</h2>
    {@render children()}
    <Button text={leave.label} onclick={leave.run} />
    <Button color="secondary" text="Move to the other side" onclick={() => (place.side = place.side === 'end' ? 'start' : 'end')} />
  </div>
</section>
