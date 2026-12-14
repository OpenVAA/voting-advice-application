<!--@component

# App outer layout

Defines the outer layout for the application, including the header and menu.

### Snippets

- `children`: `main` content of the page, normally a `MainContent` component.
- `menu`: the navigation menu, normally a `VoterNav` or `ContestantNav` component.
- `actions`: the app's top-bar actions, rendered in the header, normally a `VoterTopBarActions`, `ContestantTopBarActions` or `AdminTopBarActions` component.

### Properties

- `menuId`: the id of the navigation menu in the `menu` slot.
- `isDrawerOpen`: a bindable boolean indicating whether the drawer is open or not. NB. To close the drawer, use the method in `LayoutContext.navigation`.

### Keyboard

- Escape closes the open drawer and returns focus to the menu button, unless a modal dialog is open or another handler has already taken the key.
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { hasOpenDialog } from '#lib/components/modal/openDialogs.ts';
  import { Video } from '#lib/components/video/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import Header from './Header.svelte';
  import type { LayoutProps } from './Layout.type';

  let { menuId, isDrawerOpen = $bindable(false), menu, actions, children }: LayoutProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Constants
  ////////////////////////////////////////////////////////////////////

  const mainContentId = 'mainContent';
  const drawerToggleId = 'pageDrawerToggle';

  ////////////////////////////////////////////////////////////////////
  // Layout and navigation menu management
  ////////////////////////////////////////////////////////////////////

  const appCtx = getAppContext();
  const { t, track } = appCtx;
  const { pageStyles, navigation, navigationSettings, video } = getLayoutContext();
  navigation.close = closeDrawer;

  /** The menu button in `Header` that opens the drawer. Bound from `Header` so that `closeDrawer()` can return focus to it. */
  let drawerOpenElement = $state<HTMLButtonElement>();

  /** How many animation frames opening the drawer waits at most for its close button to take focus. */
  const FOCUS_FRAME_LIMIT = 60;

  /**
   * Open the drawer and move focus to its close button. The rest of the page is inert while the drawer is open, so the keyboard stays in the menu.
   */
  function openDrawer() {
    if (navigationSettings.current.hide) return;
    isDrawerOpen = true;
    focusWhenShown('drawerCloseButton');
    track('menu_open');
  }

  /**
   * Focus an element of the drawer as soon as it can take focus. The drawer is shown with a transition, during which its elements are not yet focusable, so the focus is retried on each animation frame until it lands or the drawer closes.
   * @param id - The id of the element to focus.
   */
  function focusWhenShown(id: string, frame = 0): void {
    if (!isDrawerOpen || frame > FOCUS_FRAME_LIMIT) return;
    const element = document.getElementById(id);
    element?.focus();
    if (!element || document.activeElement !== element) requestAnimationFrame(() => focusWhenShown(id, frame + 1));
  }

  /**
   * Close the drawer and return focus to the menu button that opened it, so keyboard navigation continues from there (WCAG 2.4.3). The button is focused once the page is no longer inert.
   */
  async function closeDrawer() {
    isDrawerOpen = false;
    await tick();
    drawerOpenElement?.focus();
  }

  /**
   * Close the open drawer on Escape. The listener is on `window`, so it runs after the modals' `document` listeners, and a key one of them took arrives `defaultPrevented`. A drawer beneath an open modal is never closed.
   * @param e - The keyboard event.
   */
  function handleKeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !isDrawerOpen || e.defaultPrevented || hasOpenDialog()) return;
    e.preventDefault();
    closeDrawer();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- Skip link for screen readers and keyboard users. We use tabindex="1" so that's it's available before any alerts injected by layouts. -->
<!-- svelte-ignore a11y_positive_tabindex -->
<a href="#{mainContentId}" tabindex="1" class="sr-only focus:not-sr-only">{t('common.skipToMain')}</a>

<!-- Drawer container -->
<div class="drawer {pageStyles.current.drawer.background}">
  <!-- NB. The Wave ARIA checker will show an error for this, but the use of both the
    non-hidden labels in aria-labelledby should be okay for screen readers. -->
  <input
    id={drawerToggleId}
    bind:checked={isDrawerOpen}
    type="checkbox"
    class="drawer-toggle"
    disabled={navigationSettings.current.hide}
    tabindex="-1"
    aria-hidden="true"
    aria-label={t('common.openCloseMenu')} />

  <!-- Drawer content -->
  <div class="drawer-content flex flex-col" inert={isDrawerOpen}>
    <Header {menuId} {openDrawer} {isDrawerOpen} {actions} bind:drawerOpenElement />
    <main id={mainContentId} class="flex flex-grow flex-col items-stretch">
      <!-- Video, in an inline-size query container whose width the player's `cqw` sizes resolve against -->
      <div
        class="@container flex max-h-dvh w-screen justify-center overflow-hidden transition-all sm:mt-[1.75rem] sm:w-full sm:grow-0"
        class:!max-h-[0]={!video.show}
        inert={!video.show}
        data-testid="video-container">
        <Video
          bind:this={video.player}
          bind:mode={video.mode}
          onTrack={({ data }) => track('video', data)}
          hideControls={['transcript']}
          startMode={appCtx.appSettings.video.startMode}
          waitingLoop={appCtx.appSettings.video.waitingLoop}
          class="transition-opacity {video.show ? '' : 'opacity-0'}" />
      </div>

      <!-- Default slot -->
      {@render children?.()}
    </main>
  </div>

  <!-- Drawer side menu -->
  <div class="drawer-side z-10">
    <div onclick={closeDrawer} aria-hidden="true" class="drawer-overlay cursor-pointer"></div>
    {@render menu?.()}
  </div>
</div>
