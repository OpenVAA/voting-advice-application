<!--@component
# Preview button

Floats over an app that the public cannot open now, for a visitor who is let in. Pressed, it opens a card that says why the public does not see the app, why the visitor does, and leads back to the Admin App.

- The button can be dragged anywhere and rests at the nearer side of the page. The arrow keys move it while it has focus, and the card's "Move to the other side" does the same for a pointer that cannot drag.
- Its place is kept for the visit.
- It carries no `view-transition-name` and sits below modals and drawers, which open in the top layer.

## Props

- `reason`: Why the public does not see the app.
- `app`: The app the page belongs to.
- `preview`: What lets the visitor in: a grant, with the address of the Admin App the card leads back to, or a preview link.

## Usage

```svelte
<PreviewButton
  reason="closed"
  app="voter"
  preview={{ by: 'grant', voterAppOpenWithoutPreview: false, adminHref: '/admin' }} />
```
-->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { clamp } from '#lib/utils/clamp.ts';
  import { DRAG_THRESHOLD } from '#lib/utils/pointerSortable.svelte.ts';
  import { placeAfterKey, previewPlace } from './previewPlace.svelte';
  import type { AppPreview, PreviewedApp, PreviewReason } from '#lib/preview/preview.ts';

  let { reason, app, preview }: { reason: PreviewReason; app: PreviewedApp; preview: AppPreview } = $props();

  const { t } = getComponentContext();
  const id = $props.id();

  /** The height of the top bar, which the button stays below. */
  const TOP = 56;

  let open = $state(false);
  let button: HTMLButtonElement | undefined = $state();
  /** The drag under way: the pointer's offset inside the button, the button's size and the pointer's last position. */
  let drag = $state<{ dx: number; dy: number; w: number; h: number; x: number; y: number; moved: boolean }>();
  /** Whether the press that ends now was a drag, whose click does not open the card. */
  let wasDragged = false;

  function handlePointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !button) return;
    const box = button.getBoundingClientRect();
    wasDragged = false;
    drag = {
      dx: event.clientX - box.left,
      dy: event.clientY - box.top,
      w: box.width,
      h: box.height,
      x: event.clientX,
      y: event.clientY,
      moved: false
    };
    button.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent): void {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > DRAG_THRESHOLD;
    if (!moved) return;
    drag = { ...drag, x: event.clientX, y: event.clientY, moved };
    open = false;
  }

  function handlePointerUp(): void {
    if (drag?.moved && button) {
      const box = button.getBoundingClientRect();
      const rtl = getComputedStyle(button).direction === 'rtl';
      const onLeft = box.left + box.width / 2 < window.innerWidth / 2;
      previewPlace.side = onLeft !== rtl ? 'start' : 'end';
      previewPlace.height = clamp((box.top - TOP) / (window.innerHeight - TOP - box.height), 0, 1);
      wasDragged = true;
    }
    drag = undefined;
  }

  function handleClick(): void {
    if (!wasDragged) open = !open;
    wasDragged = false;
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && open) {
      open = false;
      button?.focus();
      return;
    }
    if (event.target !== button || open || !button) return;
    const place = placeAfterKey(event.key, previewPlace, getComputedStyle(button).direction === 'rtl');
    if (!place) return;
    event.preventDefault();
    previewPlace.side = place.side;
    previewPlace.height = place.height;
  }

  function moveToOtherSide(): void {
    previewPlace.side = previewPlace.side === 'end' ? 'start' : 'end';
  }

  const title = $derived(reason === 'maintenance' ? t('preview.title.maintenance') : t(`preview.title.${app}`));
  const position = $derived(
    drag?.moved
      ? `--preview-top-bar:${TOP}px;left:${clamp(drag.x - drag.dx, 0, window.innerWidth - drag.w)}px;top:${clamp(drag.y - drag.dy, 0, window.innerHeight - drag.h)}px`
      : `--preview-top-bar:${TOP}px;--preview-height:${previewPlace.height}`
  );
</script>

<!-- svelte-warning: accepted — the region only hears the keys of the button and the card's controls inside it, which are the interactive elements; it takes no focus itself. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  class="preview"
  class:end={previewPlace.side === 'end'}
  class:start={previewPlace.side === 'start'}
  class:low={previewPlace.height > 0.5}
  class:dragging={drag?.moved}
  style={position}
  aria-label={t('preview.button')}
  data-testid="preview"
  onkeydown={handleKeydown}>
  <button
    bind:this={button}
    type="button"
    class="preview-button bg-base-content text-base-100 min-h-touch focus-visible:outline-primary inline-flex cursor-grab touch-none items-center gap-6 rounded-full px-16 text-sm font-bold shadow-xl select-none focus-visible:outline-[3px] focus-visible:outline-offset-2"
    aria-expanded={open}
    aria-controls={id}
    aria-describedby="{id}-hint"
    data-testid="preview-button"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={() => (drag = undefined)}
    onclick={handleClick}>
    <Icon name="show" size="sm" />{t('preview.button')}
  </button>
  <span id="{id}-hint" class="sr-only">{t('preview.moveHint')}</span>
  <div
    {id}
    class="preview-card bg-base-100 text-base-content border-base-300 p-lg absolute w-[min(20rem,calc(100vw-1.5rem))] rounded-lg border shadow-xl"
    hidden={!open}
    data-testid="preview-card">
    <h2 class="mb-sm text-md text-start font-bold">{title}</h2>
    <p class="mb-md text-sm">{t(`preview.others.${reason}`)}</p>
    <p class="mb-md text-sm">{t(`preview.why.${preview.by}`)}</p>
    <div class="gap-sm grid">
      {#if preview.by === 'grant'}
        <Button
          variant="main"
          icon="previous"
          href={preview.adminHref}
          text={t('preview.leave')}
          data-testid="preview-leave" />
      {/if}
      <Button text={t('preview.moveSide')} onclick={moveToOtherSide} data-testid="preview-move" />
    </div>
  </div>
</section>

<style>
  .preview {
    --gap: 0.75rem;
    position: fixed;
    z-index: 25;
    --preview-top: calc(
      var(--preview-top-bar) + var(--gap) + var(--preview-height) *
        (100dvh - var(--preview-top-bar) - 2.75rem - 2 * var(--gap))
    );
    top: var(--preview-top);
  }
  .preview:not(.dragging) {
    transition: top 0.2s;
  }
  .preview.end:not(.dragging) {
    inset-inline-end: var(--gap);
  }
  .preview.start:not(.dragging) {
    inset-inline-start: var(--gap);
  }
  .dragging .preview-button {
    cursor: grabbing;
  }
  .preview-card {
    top: calc(100% + 0.5rem);
    max-height: calc(100dvh - var(--preview-top) - 2.75rem - 0.5rem - var(--gap));
    overflow-y: auto;
  }
  .preview.low .preview-card {
    top: auto;
    bottom: calc(100% + 0.5rem);
    max-height: calc(var(--preview-top) - 0.5rem - var(--gap));
  }
  .preview.end .preview-card {
    inset-inline-end: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .preview:not(.dragging) {
      transition: none;
    }
  }
</style>
