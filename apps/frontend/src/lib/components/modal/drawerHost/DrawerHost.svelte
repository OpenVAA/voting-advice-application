<!--@component

# The app's drawer

`Layout` mounts one at each side of the page in an app that offers drawers, below that app's context init. Hosted content is rendered here, so it resolves the contexts of the app it is mounted in; openers pass no contexts. What is open belongs to the host of its `side` alone.

Shows `drawerHost.levels` (see `drawerHostState.svelte.ts`) in ONE persistent `<dialog>`, which is a column beside the page while `drawerHost.hasRoom`, and otherwise a modal drawer over the page. A window that grows or shrinks between the two keeps the content mounted.

### Properties

- `side`: The side of the page the host is at. @default 'end'
- `isNewPage`: Whether the page beside the column has just been replaced by another. A column then closes at once and leaves the focus to the navigation. @default false

### As a drawer

- **open**: `showModal()`, then the panel slides up and the backdrop fades in (CSS transitions, one frame after `showModal`).
- **payload change while open** (entity A → entity B, or entity → question info): content swaps; the dialog is not reopened, so nothing behind it repaints and no backdrop flash.
- **a payload over another** (the info of a question in an entity's opinions): another panel slides over the first, which stays mounted, scrolled and `inert`. Dismissal closes the upper one alone and focus returns to where it was in the lower one.
- **a payload with a `shape`** (the voter's answers in the results): the panel can be dragged down, and be only as tall as its content with the page behind it unshaded.
- **close**: panel slides down and backdrop fades out, THEN `dialog.close()`, so the out-animation plays in full (under reduced motion, or when closed with `instant`, the dialog closes at once).

User dismissal (close button, backdrop click, Escape) calls the payload's `onDismiss` — routed openers navigate back, and their unmount closes the host.

### As a column

- **open** and **close**: the column slides in from its own edge of the screen and out over it. `Layout` moves the page.
- **another payload, or another entity in the open one**: the content swaps, and focus goes to the column.
- **a payload over another**: it covers the lower one, which stays mounted and `inert`, and its close button says Back.
- **a payload's `shape`** has no effect.
- **the header** has the close button, and the title once the content's own heading is out of view. A payload with `hasHeader` has only the button, over its own header.

The page beside it stays in use, so the dialog is not modal: it takes focus itself when it opens, Tab goes on to the page, and closing returns focus to what opened it. Escape closes it from anywhere, unless a modal is open.

### Accessibility

As a drawer, holds `ModalContainer`'s contract rather than the `<dialog>` defaults: Escape is intercepted by a document-level key handler (the native `cancel` → `close` path would skip the host's own cleanup and the out-animation), focus enters the dialog after the open animation via `focusFirstDescendant`, the backdrop dismissal is a labelled `<button>` rather than a bare click target on the dialog, and the dialog carries `aria-modal` plus an `aria-label` fed from the payload's title getter.

### Teardown safety

`DrawerPanel` wraps the hosted payload in `<svelte:boundary>` — the only valid attributes are `onerror`, `failed` and `pending`. The host keeps rendering the payload through the out-animation after its opener stops supplying a value, and a throw raised in that flush would abort the close and leave the dialog open with no way out. The openers' last-defined-value convention (see `openEntityDrawer.svelte.ts` in `#lib/dynamic-components/entityDetails`) prevents the throw; the boundary prevents the hang. A `try/catch` cannot do this job — it cannot intercept an error raised inside Svelte's render flush.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { onDestroy, tick, untrack } from 'svelte';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { focusFirstDescendant } from '#lib/utils/aria/focus.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { animateHeight } from '#lib/utils/smoothHeight.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import { browser } from '$app/env';
  import { slideIn, slideOut } from './columnSlide';
  import { drawerHost } from './drawerHostState.svelte';
  import DrawerPanel from './DrawerPanel.svelte';
  import { hasOpenDialog, isTopmostDialog, pushOpenDialog, removeOpenDialog } from '../openDialogs';
  import type { DrawerShape, DrawerSide, HostedDrawerPayload } from './drawerHostState.svelte';

  let { side = 'end', isNewPage = false }: { side?: DrawerSide; isNewPage?: boolean } = $props();

  const { t } = getComponentContext();

  // At init rather than in an effect: an opener's `$effect` may call `drawerHost.open` in the same flush this host mounts in.
  // svelte-warning: accepted — a host stays at the side it is mounted at.
  // svelte-ignore state_referenced_locally
  if (browser) onDestroy(drawerHost.register(side));

  /**
   * The one duration for both the JS close timer and the CSS transitions.
   *
   * It reaches the transition utilities as the `--drawer-ms` custom property set on the dialog below, so the timer and the animations cannot drift apart. `Drawer.svelte` flies with the same `DELAY.xs`.
   */
  const CLOSE_DELAY = DELAY.xs;

  let dialog = $state<HTMLDialogElement>();
  /** The payloads on screen, the one on top last. Lags `drawerHost.levels` by the out-animation when closing. */
  let shown = $state.raw<ReadonlyArray<HostedDrawerPayload>>([]);
  const top = $derived(shown.at(-1));
  /** How many of the panels are in view, the rest being on their way in or out. */
  let inView = $state(0);
  /** The panel of each level. */
  const panels: Array<HTMLElement | undefined> = [];
  /** The element of the level below that had focus when each level opened. */
  const openers: Array<HTMLElement | undefined> = [];
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let upperCloseTimer: ReturnType<typeof setTimeout> | undefined;
  let focusTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => {
    clearTimeout(closeTimer);
    clearTimeout(upperCloseTimer);
    clearTimeout(focusTimer);
  });

  $effect(() => {
    const own = dialog;
    return () => removeOpenDialog(own);
  });

  /** How the dialog is open. A column sliding out still counts as one. */
  let mode = $state<'closed' | 'drawer' | 'column'>('closed');

  $effect(() => {
    const next = drawerHost.side === side ? drawerHost.levels : [];
    const { hasRoom } = drawerHost;
    untrack(() => {
      if (!dialog) return;
      if (cancelSlide && next.length) closeDialog();
      if (mode === 'closed') {
        if (hasRoom) showInColumn(next);
        else showInDrawer(next);
        return;
      }
      if (next.length && hasRoom !== (mode === 'column')) changeMode();
      if (mode === 'column') showInColumn(next);
      else showInDrawer(next);
    });
  });

  function showInDrawer(next: ReadonlyArray<HostedDrawerPayload>): void {
    if (!dialog) return;
    if (next.length) {
      clearTimeout(closeTimer);
      if (!dialog.open) {
        shown = next;
        mode = 'drawer';
        dialog.showModal();
        pushOpenDialog(dialog);
        afterTwoFrames(next, () => (inView = next.length));
        focusAfterOpen(next, () => dialog);
      } else if (next !== shown) {
        // Content swap in place: no second `showModal()`, so nothing behind repaints and the backdrop does not flash.
        if (next.length > shown.length) openUpper(next);
        else if (isBelow(next)) closeUpper(next);
        else swap(next);
      }
    } else if (shown.length) {
      clearTimeout(focusTimer);
      inView = 0;
      // Under reduced motion both transitions are off, so waiting out the animation would leave the dialog sitting there with no motion at all. An instant close must have the dialog gone before a navigation moves focus.
      if (isInstant()) closeDialog();
      else closeTimer = setTimeout(closeDialog, CLOSE_DELAY);
    }
  }

  /** Whether the payloads are those shown without the ones on top. */
  function isBelow(next: ReadonlyArray<HostedDrawerPayload>): boolean {
    return next.length < shown.length && next.every((level, i) => level === shown[i]);
  }

  ////////////////////////////////////////////////////////////////////
  // The column
  ////////////////////////////////////////////////////////////////////

  /** The element outside the dialog that had focus when the column last got something to show. */
  let opener: HTMLElement | undefined;
  /** Ends the slide of a column on its way out. */
  let cancelSlide: (() => void) | undefined;

  function showInColumn(next: ReadonlyArray<HostedDrawerPayload>): void {
    if (!dialog || next === shown || cancelSlide) return;
    if (!next.length) {
      if (shown.length) closeColumn();
      return;
    }
    const wasClosed = mode === 'closed';
    const isClosingUpper = isBelow(next);
    if (next.length > shown.length && shown.length) openers[next.length - 1] = activeElement();
    else if (!isClosingUpper) rememberOpener();
    shown = next;
    inView = next.length;
    if (isClosingUpper) {
      void tick().then(() => openers[next.length]?.focus({ preventScroll: true }));
      return;
    }
    if (wasClosed) {
      mode = 'column';
      // `show()` would also move focus into the content and scroll the page to it.
      dialog.setAttribute('open', '');
      isEntering = !prefersReducedMotion();
    }
    focusColumn();
  }

  function closeColumn(): void {
    if (isNewPage || drawerHost.instant) return closeDialog();
    const hadFocus = !activeElement() || dialog?.contains(document.activeElement);
    if (hadFocus && opener?.isConnected) opener.focus({ preventScroll: true });
    if (!dialog || prefersReducedMotion()) return closeDialog();
    dialog.inert = true;
    cancelSlide = slideOut(dialog, side, closeDialog);
  }

  /** Whether the column slides in once the page has made room for it. */
  let isEntering = $state(false);
  $effect(() => {
    if (!isEntering || drawerHost.placedSide !== side) return;
    isEntering = false;
    if (dialog && mode === 'column' && !cancelSlide) slideIn(dialog, side);
  });

  function activeElement(): HTMLElement | undefined {
    const { activeElement: element } = document;
    return element instanceof HTMLElement && element !== document.body ? element : undefined;
  }

  function rememberOpener(): void {
    const element = activeElement();
    if (element && !dialog?.contains(element)) opener = element;
  }

  function focusColumn(): void {
    dialog?.focus({ preventScroll: true });
  }

  /** Turn an open drawer into a column or back, with what has focus in it keeping it. */
  function changeMode(): void {
    if (!dialog) return;
    const focused = dialog.contains(document.activeElement) ? activeElement() : undefined;
    clearTimeout(focusTimer);
    dialog.close();
    removeOpenDialog(dialog);
    inView = shown.length;
    if (mode === 'drawer') {
      rememberOpener();
      mode = 'column';
      dialog.setAttribute('open', '');
    } else {
      mode = 'drawer';
      // The dialog is still laid out as the column, which `showModal()` scrolls the page to.
      const top = scrollY;
      dialog.showModal();
      scrollTo({ top, behavior: 'instant' });
      pushOpenDialog(dialog);
    }
    (focused ?? (mode === 'drawer' ? dialog : opener))?.focus({ preventScroll: true });
  }

  // Another entity in the same payload: only its title tells.
  const title = $derived(top?.title());
  $effect(() => {
    void title;
    untrack(() => {
      if (mode !== 'column' || cancelSlide || dialog?.contains(document.activeElement)) return;
      rememberOpener();
      focusColumn();
    });
  });

  function shapeOf(level: HostedDrawerPayload | undefined): DrawerShape {
    return level?.shape?.() ?? {};
  }

  ////////////////////////////////////////////////////////////////////
  // A panel that changes size grows or shrinks smoothly
  ////////////////////////////////////////////////////////////////////

  const sizes = $derived(mode === 'column' ? '' : shown.map((level) => shapeOf(level).size ?? 'full').join());
  let heightsBefore: Array<number | undefined> = [];

  $effect.pre(() => {
    void sizes;
    heightsBefore = panels.map((panel) => panel?.offsetHeight);
  });
  $effect(() => {
    if (!sizes) return;
    panels.forEach((panel, i) => {
      const before = heightsBefore[i];
      if (panel && before) animateHeight(panel, before);
    });
  });

  function isInstant(): boolean {
    return drawerHost.instant || prefersReducedMotion();
  }

  function closeDialog(): void {
    clearTimeout(upperCloseTimer);
    cancelSlide?.();
    cancelSlide = undefined;
    dialog?.close();
    if (dialog) dialog.inert = false;
    removeOpenDialog(dialog);
    mode = 'closed';
    isEntering = false;
    shown = [];
    inView = 0;
  }

  /** Run `reveal` after one frame in the closed-state styles, so that the slide-up and fade-in transitions run. It is skipped if the drawer was closed or given another payload in the meantime. */
  function afterTwoFrames(opened: ReadonlyArray<HostedDrawerPayload>, reveal: () => void): void {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (drawerHost.current?.key === opened.at(-1)?.key) reveal();
      })
    );
  }

  /** Focus entry mirrors `ModalContainer`: after `DELAY.sm`, and into the first focusable descendant. The backdrop button is `tabindex="-1"`, so it is skipped and focus lands inside the panel. */
  function focusAfterOpen(opened: ReadonlyArray<HostedDrawerPayload>, panel: () => HTMLElement | undefined): void {
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      // The drawer may have been dismissed or given another payload while the timer ran.
      const element = panel();
      if (dialog?.open && element && drawerHost.current?.key === opened.at(-1)?.key) focusFirstDescendant(element);
    }, DELAY.sm);
  }

  function openUpper(next: ReadonlyArray<HostedDrawerPayload>): void {
    clearTimeout(upperCloseTimer);
    openers[next.length - 1] = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    inView = shown.length;
    shown = next;
    afterTwoFrames(next, () => (inView = next.length));
    focusAfterOpen(next, () => panels[next.length - 1]);
  }

  function swap(next: ReadonlyArray<HostedDrawerPayload>): void {
    clearTimeout(upperCloseTimer);
    inView = next.length;
    shown = next;
    if (next.length > 1) focusAfterOpen(next, () => panels[next.length - 1]);
  }

  function closeUpper(next: ReadonlyArray<HostedDrawerPayload>): void {
    clearTimeout(focusTimer);
    clearTimeout(upperCloseTimer);
    inView = next.length;
    function finish(): void {
      shown = next;
      // The lower panel takes focus again only once it is no longer inert.
      void tick().then(() => openers[next.length]?.focus({ preventScroll: true }));
    }
    if (isInstant()) finish();
    else upperCloseTimer = setTimeout(finish, CLOSE_DELAY);
  }

  function dismiss(): void {
    // What is shown outlives `drawerHost.levels` only through a close animation, so a key mismatch means the panel on top is already closing.
    if (!top || drawerHost.current?.key !== top.key) return;
    if (top.onDismiss) top.onDismiss();
    else drawerHost.close(top.key);
  }

  /** Escape via a document-level handler rather than the dialog's native close, for `ModalContainer`'s stated reason: the native behaviour closes the dialog before any cleanup can run. The dialog's own `cancel` is suppressed below so the two cannot both fire. The drawer takes the key only while it is the topmost open modal (see `openDialogs.ts`), so a modal shown above it, such as a consent prompt, takes the Escape first. The key's propagation is stopped and its default action cancelled too, so the browser's own Escape handling sends no `cancel` to another modal dialog, such as a consent prompt open under the drawer. A column takes the key only while no modal is open. */
  function handleEscape(e: KeyboardEvent): void {
    if (e.defaultPrevented || (mode === 'column' ? cancelSlide || hasOpenDialog() : !isTopmostDialog(dialog))) return;
    if (top && e.key === 'Escape') {
      dismiss();
      e.stopPropagation();
      e.preventDefault();
    }
  }

  /** Force the dialog shut without waiting for anything. Only used as the boundary's recovery: a payload that cannot render must not be able to hold the dialog open. */
  function forceClose(): void {
    clearTimeout(closeTimer);
    clearTimeout(focusTimer);
    closeDialog();
    drawerHost.close();
  }

  /**
   * The boundary's recovery path. EVERY statement is guarded: a throw raised inside `onerror` puts the host straight back into the hung state the boundary exists to prevent, which is the one failure this handler cannot be allowed to have.
   */
  function handlePayloadError(error: unknown): void {
    try {
      log.error(`DrawerHost payload failed to render: ${error instanceof Error ? error.message : String(error)}`);
    } catch {
      // A logger that throws must not be the reason the dialog stays open.
    }
    try {
      forceClose();
    } catch {
      // Nothing further can be done here; the dialog is already in its least-bad state.
    }
  }
</script>

<svelte:document onkeydown={handleEscape} />
<!-- bind: keep — `dialog` is a single $state ref read in the effect and the handlers -->
<dialog
  bind:this={dialog}
  tabindex="-1"
  class={mode === 'column'
    ? [
        'group inset-x-auto top-0 z-1 m-0 h-(--column-height) max-h-none w-auto max-w-none min-w-0 self-start border-0 bg-transparent p-0 text-inherit outline-none [grid-area:column]',
        // Out of the page's flow until the page has made room for it.
        drawerHost.placedSide === side ? 'sticky' : 'fixed'
      ]
    : [
        'fixed inset-0 m-0 hidden h-full max-h-full w-full max-w-full items-end justify-items-center overflow-hidden border-0 bg-transparent p-0 outline-none open:grid',
        'backdrop:bg-neutral backdrop:transition-opacity backdrop:duration-(--drawer-ms) backdrop:ease-out motion-reduce:backdrop:transition-none',
        inView && shapeOf(shown[0]).size !== 'content' ? 'backdrop:opacity-60' : 'backdrop:opacity-0'
      ]}
  style:--drawer-ms="{CLOSE_DELAY}ms"
  style:view-transition-name={mode === 'column' ? 'drawer-column' : undefined}
  aria-modal={mode === 'column' ? undefined : 'true'}
  aria-label={title}
  oncancel={(e) => {
    // Suppress the native Escape close: it would remove the dialog before the out-animation and before `dismiss()` can route. `handleEscape` above owns the key.
    e.preventDefault();
  }}
  data-side={mode === 'column' ? side : undefined}
  data-testid={shown[0]?.testId}>
  {#if mode !== 'column'}
    <!-- Backdrop dismissal as a labelled control, per `ModalContainer`. `tabindex="-1"` keeps it out of the tab order (it duplicates the floating close button below) while leaving it a real, named button for pointer and AT users. -->
    <button type="button" class="absolute inset-0 z-0 cursor-default bg-transparent" tabindex="-1" onclick={dismiss}>
      <span class="sr-only">{t('common.closeDialog')}</span>
    </button>
  {/if}

  {#each shown as level, i (i)}
    <DrawerPanel
      {level}
      index={i}
      isColumn={mode === 'column'}
      isTop={level === top}
      isInView={i < inView}
      shape={shapeOf(level)}
      onDismiss={dismiss}
      onError={handlePayloadError}
      attach={(element) => {
        panels[i] = element;
        return () => (panels[i] = undefined);
      }} />
  {/each}
</dialog>
