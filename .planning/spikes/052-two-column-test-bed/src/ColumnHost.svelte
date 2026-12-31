<!--
The app's drawer, which takes the second column when there is room for it. The shell has one at each side of the page.

It is a `<dialog>` in the layout: the `open` attribute alone puts it in the column, where the page beside it stays in use, and `showModal()` makes it today's drawer. The content stays mounted when the window changes between the two. Everything that opens it (`openEntityDrawer`, `QuestionExtendedInfoButton`, `EntityInfoTable`) is the app's own, unchanged.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { Icon } from '#lib/components/icon/index.ts';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { isTopmostDialog, pushOpenDialog, removeOpenDialog } from '#lib/components/modal/openDialogs.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { bed } from './bed.svelte';
  import { column } from './column.svelte';
  import type { Side } from './column.svelte';
  import type { HostedDrawerPayload } from '#lib/components/modal/drawerHost/index.ts';

  /** There is one host for each side; what is open belongs to one of them, also as a drawer. */
  let { side }: { side: Side } = $props();

  const CLOSE_MS = 200;
  const SLIDE = { duration: 280, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };

  let dialog = $state<HTMLDialogElement>();
  let shown = $state.raw<ReadonlyArray<HostedDrawerPayload>>([]);
  let mode = $state<'closed' | 'column' | 'modal'>('closed');
  let isClosing = $state(false);
  /** On its way out of the column, over the page, which already has the room. */
  let isLeaving = $state(false);
  const isColumn = $derived(mode === 'column' || isLeaving);
  let scrolled = $state(false);
  /** What had the focus outside the drawer when it last got something to show, and in each level when the next one opened. */
  let opener: HTMLElement | undefined;
  let openerItem: HTMLElement | null = null;
  const openers: Array<HTMLElement | undefined> = [];
  let timer: ReturnType<typeof setTimeout>;

  const top = $derived(shown.at(-1));
  const title = $derived(top?.title());

  function active(): HTMLElement | undefined {
    return document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  }
  function rememberOpener(): void {
    const element = active();
    if (element && element !== document.body && !dialog?.contains(element)) {
      opener = element;
      openerItem = element.closest('li');
    }
  }
  /** What opened the drawer, or what stands in its place when the page has drawn it anew. */
  function currentOpener(): HTMLElement | null | undefined {
    return opener?.isConnected ? opener : openerItem?.querySelector<HTMLElement>('a, button');
  }
  function area(): HTMLElement | undefined {
    return [...(dialog?.querySelectorAll<HTMLElement>('[data-area]') ?? [])].at(-1);
  }
  const focusDialog = () => dialog?.focus({ preventScroll: true });

  $effect(() => {
    const levels = column.popupSide === side ? drawerHost.levels : [];
    const next = !levels.length ? 'closed' : column.hasRoom ? 'column' : 'modal';
    untrack(() => {
      if (!dialog) return;
      clearTimeout(timer);
      isClosing = false;
      if (next === 'closed') {
        if (mode === 'closed') return;
        if (mode === 'modal' && !drawerHost.instant && !prefersReducedMotion()) {
          isClosing = true;
          timer = setTimeout(close, CLOSE_MS);
        } else if (mode === 'column' && column.hasRoom && !drawerHost.instant && !prefersReducedMotion()) leave();
        else close();
        return;
      }
      if (isLeaving) close();
      const from = shown;
      if (levels !== from) scrolled = false;
      if (levels.length > from.length) {
        if (from.length) openers[from.length] = active();
        else rememberOpener();
      }
      shown = levels;
      if (next !== mode) turn(next);
      else if (levels.length < from.length) void tick().then(() => openers[levels.length]?.focus({ preventScroll: true }));
      else if (levels !== from) focusDialog();
    });
  });

  /** Opens the dialog in the other way, with what has the focus in it keeping it. */
  function turn(next: 'column' | 'modal'): void {
    const had = mode !== 'closed' && dialog?.contains(document.activeElement) ? active() : undefined;
    const wasOpen = mode !== 'closed';
    if (dialog?.open) {
      dialog.close();
      removeOpenDialog(dialog);
    }
    mode = next;
    if (next === 'modal') {
      dialog?.showModal();
      if (dialog) pushOpenDialog(dialog);
    } else if (dialog) {
      // `show()` would also move the focus and scroll the page to it.
      dialog.open = true;
      if (!wasOpen) void enter();
    }
    if (had) had.focus({ preventScroll: true });
    else if (wasOpen && next === 'column') currentOpener()?.focus({ preventScroll: true });
    else focusDialog();
  }

  /** How far the column is from being out of the screen at its own side. */
  function distance(box: DOMRect): number {
    const isRight = (side === 'end') === (getComputedStyle(document.documentElement).direction === 'ltr');
    return isRight ? innerWidth - box.left : -box.right;
  }

  async function enter(): Promise<void> {
    // The shell gives the column its place in the first step after this one.
    await tick();
    await tick();
    if (!dialog || mode !== 'column' || prefersReducedMotion()) return;
    dialog.animate([{ transform: `translateX(${distance(dialog.getBoundingClientRect())}px)` }, { transform: 'none' }], SLIDE);
  }

  function leave(): void {
    if (!dialog) return;
    const box = dialog.getBoundingClientRect();
    returnFocus();
    mode = 'closed';
    isLeaving = true;
    dialog.inert = true;
    Object.assign(dialog.style, { position: 'fixed', left: `${box.left}px`, right: 'auto', top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, margin: '0' });
    const slide = dialog.animate([{ transform: 'none' }, { transform: `translateX(${distance(box)}px)` }], { ...SLIDE, fill: 'forwards' });
    slide.onfinish = () => isLeaving && close();
  }

  function returnFocus(): void {
    const hadFocus = !!dialog?.contains(document.activeElement) || document.activeElement === document.body;
    (hadFocus ? currentOpener() : active())?.focus({ preventScroll: true });
  }

  function close(): void {
    const wasLeaving = isLeaving;
    const hadFocus = !!dialog?.contains(document.activeElement) || document.activeElement === document.body;
    const before = active();
    dialog?.getAnimations().forEach((animation) => animation.cancel());
    dialog?.close();
    if (dialog) {
      dialog.style.cssText = '';
      dialog.inert = false;
    }
    removeOpenDialog(dialog);
    mode = 'closed';
    isLeaving = false;
    shown = [];
    isClosing = false;
    if (!wasLeaving) (hadFocus ? currentOpener() : before)?.focus({ preventScroll: true });
  }

  // Another entity in the same drawer: the payload is the same, and only what it shows has changed.
  $effect(() => {
    void title;
    untrack(() => {
      if (mode !== 'column' || dialog?.contains(document.activeElement)) return;
      rememberOpener();
      focusDialog();
      if (bed.knobs.swap === 'top') area()?.scrollTo(0, 0);
    });
  });

  function dismiss(): void {
    if (top?.onDismiss) top.onDismiss();
    else drawerHost.close(top?.key);
  }

  function handleEscape(event: KeyboardEvent): void {
    if (mode === 'closed' || event.key !== 'Escape' || event.defaultPrevented || !top) return;
    if (mode === 'modal' ? !isTopmostDialog(dialog) : document.querySelector('dialog:modal, [popover]:popover-open')) return;
    event.preventDefault();
    dismiss();
  }
</script>

<svelte:document onkeydown={handleEscape} />

<dialog
  bind:this={dialog}
  tabindex="-1"
  class={['host', mode === 'modal' ? 'as-drawer' : isColumn && 'as-column', isClosing && 'closing']}
  aria-label={title}
  aria-modal={mode === 'modal' ? 'true' : undefined}
  oncancel={(event) => event.preventDefault()}
  data-testid="second-column"
  data-side={side}>
  {#if mode === 'modal'}<button class="backdrop" tabindex="-1" aria-label="Close" onclick={dismiss}></button>{/if}
  {#each shown as level, i (i)}
    <div class="panel" inert={level !== top} style:--level={i} in:fly={{ x: isColumn && i ? 32 : 0, duration: prefersReducedMotion() || !i ? 0 : 200 }}>
      <div class="head" class:scrolled>
        {#if isColumn}
          <span class="name" aria-hidden="true">{scrolled && !level.key.startsWith('answers') ? title : ''}</span>
        {/if}
        <button class="close" onclick={dismiss}>
          {#if i && isColumn}<Icon name="previous" />Back{:else}<Icon name="close" /><span class="sr-only">Close</span>{/if}
        </button>
      </div>
      <div class="area" data-area onscroll={(event) => (scrolled = event.currentTarget.scrollTop > 40)}>
        {#key level.key}<level.component {...level.props()} />{/key}
      </div>
    </div>
  {/each}
</dialog>

<style>
  .host { display: none; padding: 0; border: 0; max-width: none; max-height: none; background: none; color: inherit; outline: none; }
  .host[open] { display: block; }
  .panel { background: var(--color-base-100); display: flex; flex-direction: column; overflow: hidden; }
  .panel[inert] { visibility: hidden; }
  .as-drawer .panel[inert] { visibility: visible; }
  .area { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 32px; }
  .head { position: absolute; z-index: 20; inset: 0 0 auto; height: 44px; display: flex; align-items: center; justify-content: flex-end; pointer-events: none; border-radius: 16px 16px 0 0; }
  .name { flex: 1; min-width: 0; padding-inline-start: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .close { pointer-events: auto; min-width: 44px; height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 0 10px; color: var(--color-primary); font-weight: 700; font-size: 14px; cursor: pointer; border-radius: 12px; }

  /* In the column. */
  .as-column { position: sticky; inset: auto; top: 0; margin: 0; width: auto; min-width: 0; height: var(--column-height); grid-area: second; z-index: 1; }
  .as-column .panel { position: absolute; inset: 16px 0; border: 1px solid var(--color-base-300); border-radius: 16px; }
  .as-column .head { position: relative; flex: none; background: var(--color-base-100); border-bottom: 1px solid transparent; }
  .as-column .head.scrolled { border-color: var(--color-base-300); }
  .as-column .area:has(> :global(article)) { margin-top: -12px; }
  .as-column:focus-visible .panel { border-color: var(--color-base-content); }
  :global([data-scroll='one']) .as-column { position: relative; height: auto; margin-top: var(--column-offset); }
  :global([data-scroll='one']) .as-column .panel { position: relative; inset: auto; }
  :global([data-scroll='one']) .as-column .panel[inert] { display: none; }

  /* As a drawer. */
  .as-drawer { position: fixed; inset: 0; width: 100%; height: 100%; }
  .as-drawer::backdrop { background: var(--color-neutral); opacity: 0.6; }
  .backdrop { position: absolute; inset: 0; cursor: default; }
  .as-drawer .panel { position: absolute; inset: calc(48px + var(--level) * 32px) 0 0; max-width: 36rem; margin-inline: auto; border-radius: 16px 16px 0 0; animation: rise 200ms ease-out; transition: transform 200ms ease-in; }
  .as-drawer .head { inset: auto 0 0; }
  .as-drawer .close { background: var(--color-base-100); border: 1px solid var(--color-base-300); margin: 0 12px 24px; }
  .as-drawer.closing .panel { transform: translateY(100%); }
  .as-drawer.closing::backdrop { opacity: 0; transition: opacity 200ms; }

  @keyframes rise { from { transform: translateY(100%); } }
  @media (prefers-reduced-motion: reduce) {
    .host, .panel { animation: none !important; transition: none !important; }
  }
</style>
