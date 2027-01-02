<!--@component
# Preview button

Floats over an app that the public cannot open now, for a visitor who is let in. Pressed, it opens a card that says why the public does not see the app, why the visitor does, and leads back to the Admin App.

- The button can be dragged anywhere and rests at the nearer side of the page. The arrow keys move it while it has focus, and the card's "Move to the other side" does the same for a pointer that cannot drag.
- Its place is kept for the visit.
- It carries no `view-transition-name` and sits below modals and drawers, which open in the top layer.

## Props

- `reason`: Why the public does not see the app.
- `app`: The app the page belongs to.
- `adminHref`: The address of the Admin App, for a visitor who administers the project. Without it the visitor is one who opened a preview link.

## Usage

```svelte
<PreviewButton reason="closed" app="voter" adminHref="/admin" />
```
-->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { clamp } from '#lib/utils/clamp.ts';
  import { DRAG_THRESHOLD } from '#lib/utils/pointerSortable.svelte.ts';
  import { placeAfterKey, previewPlace } from './previewPlace.svelte';
  import type { PreviewedApp, PreviewReason } from '#lib/preview/preview.ts';

  let { reason, app, adminHref }: { reason: PreviewReason; app: PreviewedApp; adminHref?: string } = $props();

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
    class="preview-button"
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
  <div {id} class="preview-card" hidden={!open} data-testid="preview-card">
    <h2>{title}</h2>
    <p>{t(`preview.others.${reason}`)}</p>
    <p>{t(adminHref ? 'preview.why.grant' : 'preview.why.link')}</p>
    <div class="gap-sm grid">
      {#if adminHref}
        <Button variant="main" icon="previous" href={adminHref} text={t('preview.leave')} data-testid="preview-leave" />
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
  .preview-button {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 2.75rem;
    padding: 0 1rem;
    border-radius: 999px;
    background: var(--color-base-content);
    color: var(--color-base-100);
    font-weight: 700;
    font-size: 0.875rem;
    box-shadow: 0 2px 12px #0005;
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .dragging .preview-button {
    cursor: grabbing;
  }
  .preview-button:focus-visible {
    outline: 3px solid var(--color-primary);
    outline-offset: 2px;
  }
  .preview-card {
    position: absolute;
    top: calc(100% + 0.5rem);
    width: min(20rem, calc(100vw - 1.5rem));
    max-height: calc(100dvh - var(--preview-top) - 2.75rem - 0.5rem - var(--gap));
    overflow-y: auto;
    padding: 1.25rem;
    background: var(--color-base-100);
    color: var(--color-base-content);
    border: 1px solid var(--color-base-300);
    border-radius: 0.75rem;
    box-shadow: 0 4px 30px #0004;
  }
  .preview.low .preview-card {
    top: auto;
    bottom: calc(100% + 0.5rem);
    max-height: calc(var(--preview-top) - 0.5rem - var(--gap));
  }
  .preview.end .preview-card {
    inset-inline-end: 0;
  }
  .preview-card h2 {
    margin: 0 0 0.5rem;
    font-size: 1rem;
    font-weight: 700;
    text-align: start;
  }
  .preview-card p {
    margin: 0 0 0.625rem;
    font-size: 0.875rem;
  }
  @media (prefers-reduced-motion: reduce) {
    .preview:not(.dragging) {
      transition: none;
    }
  }
</style>
