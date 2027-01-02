<!--@component

# App outer layout

Defines the outer layout for the application, including the header and menu.

### Snippets

- `children`: `main` content of the page, normally a `MainContent` component.
- `menu`: the navigation menu, normally a `VoterNav` or `ContestantNav` component.
- `actions`: the app's top-bar actions, rendered in the header, normally a `VoterTopBarActions`, `ContestantTopBarActions` or `AdminTopBarActions` component.

### Properties

- `menuId`: the id of the navigation menu in the `menu` slot.
- `drawers`: Whether the app offers drawers. The layout then mounts a `DrawerHost` before the page and one after it.
- `isMenuOpen`: a bindable boolean indicating whether the navigation menu is open or not. NB. To close the menu, use the method in `LayoutContext.navigation`.

### Two columns

On a wide screen what `drawerHost` shows is a column of its own beside `main`, at the side its opener asked for, and `main` moves aside and keeps in its place what the user pressed. The page needs at least 900 px, or more where `pageStyles.main.minWidth` asks for it. The page's own column narrows first, and the two are equal from 1024 px.

### Accessibility

- The menu is a modal dialog, a `ModalContainer` shown as a sheet at the start edge of the page. Opening it moves focus to the menu's close button (`#drawerCloseButton`), and the page behind it cannot be reached while it is open.
- Escape, a click on the backdrop and `LayoutContext.navigation.close()` close the menu and return focus to the menu button. Escape closes only the topmost dialog, so a modal opened above the menu takes it first.
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { COLUMN_SLIDE, DrawerHost, drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { ModalContainer } from '#lib/components/modal/index.ts';
  import { Video } from '#lib/components/video/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext, videoNavigationAction } from '#lib/contexts/layout/index.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { browser } from '$app/env';
  import { page } from '$app/state';
  import Header from './Header.svelte';
  import type { DrawerSide } from '#lib/components/modal/drawerHost/index.ts';
  import type { LayoutProps } from './Layout.type';

  let { menuId, drawers = false, isMenuOpen = $bindable(false), menu, actions, children }: LayoutProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Constants
  ////////////////////////////////////////////////////////////////////

  const mainContentId = 'mainContent';

  ////////////////////////////////////////////////////////////////////
  // Layout and navigation menu management
  ////////////////////////////////////////////////////////////////////

  const appCtx = getAppContext();
  const { t, track } = appCtx;
  const { pageStyles, navigation, navigationSettings, video } = getLayoutContext();
  navigation.close = closeMenu;

  /** The button in `Header` that opens the menu. Bound from `Header` so that focus returns to it when the menu closes. */
  let menuButton = $state<HTMLButtonElement>();

  /** The dialog that holds the menu. */
  let menuDialog: ModalContainer | undefined = $state();

  /** Open the menu. The dialog moves focus to its close button. */
  function openMenu() {
    if (navigationSettings.current.hide) return;
    menuDialog?.openModal();
    track('menu_open');
  }

  /** Close the menu. Its `onClose` returns focus to the menu button. */
  function closeMenu() {
    if (isMenuOpen) menuDialog?.closeModal();
  }

  /** Return focus to the menu button, so keyboard navigation continues from there (WCAG 2.4.3). */
  function handleMenuClose() {
    menuButton?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // Two columns
  ////////////////////////////////////////////////////////////////////

  const REM = 16;
  /** The least width of the app, in pixels, for two columns. */
  const MIN_TWO_COLUMNS = 900;
  /** The least width of the drawer's column, which is what each column has at 1024 px, and all the paddings of the two, in rem. */
  const MIN_COLUMN = 29.75;
  const PADDINGS = 4;

  let width = $state(browser ? document.documentElement.clientWidth : 0);
  let windowHeight = $state(0);
  let headerHeight = $state(0);
  let scrollY = $state(0);
  let main = $state<HTMLElement>();

  const { minWidth, maxWidth } = $derived(pageStyles.current.main);
  $effect.pre(() => {
    drawerHost.hasRoom = drawers && width >= Math.max(MIN_TWO_COLUMNS, (minWidth + MIN_COLUMN + PADDINGS) * REM);
  });

  let shownRoute = $state(page.route.id);
  const isNewPage = $derived(page.route.id !== shownRoute);

  $effect(() => {
    const next = drawerHost.columnSide;
    untrack(() => {
      if (next !== drawerHost.placedSide) void moveMain(next);
    });
  });
  // After the hosts and the effect above have used it.
  $effect(() => {
    shownRoute = page.route.id;
  });

  /** Give the drawer's column its room or take it back, with the element the user pressed kept at its height on the screen. */
  async function moveMain(next: DrawerSide | undefined): Promise<void> {
    const isSamePage = !isNewPage;
    const element = heldElement();
    const top = element?.getBoundingClientRect().top ?? 0;
    const left = main?.getBoundingClientRect().left ?? 0;
    // The column that is closing measures itself in its old place first.
    await tick();
    if (next !== drawerHost.columnSide) return;
    drawerHost.placedSide = next;
    await tick();
    if (!main || !isSamePage) return;
    if (element?.isConnected) scrollBy({ top: element.getBoundingClientRect().top - top, behavior: 'instant' });
    const x = left - main.getBoundingClientRect().left;
    if (x && !prefersReducedMotion())
      main.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], COLUMN_SLIDE);
  }

  function heldElement(): Element | undefined {
    const element = main?.querySelector('[aria-current="true"]') ?? document.activeElement;
    return element && main?.contains(element) ? element : undefined;
  }
</script>

<svelte:window bind:innerHeight={windowHeight} bind:scrollY />

<!-- Skip link for screen readers and keyboard users. -->
<!-- svelte-warning: accepted — the skip link takes tabindex 1 so that it comes before any alerts the layouts inject. -->
<!-- svelte-ignore a11y_positive_tabindex -->
<a href="#{mainContentId}" tabindex="1" class="sr-only focus:not-sr-only">{t('common.skipToMain')}</a>

<div class="flex min-h-dvh w-full flex-col {pageStyles.current.drawer.background}" bind:clientWidth={width}>
  <div bind:clientHeight={headerHeight}>
    <Header {menuId} {openMenu} {isMenuOpen} {actions} bind:menuButton />
  </div>
  <!-- A column slides in from beyond the edge of the screen. -->
  <div class="flex grow flex-col overflow-x-clip">
    <div
      class={drawerHost.placedSide
        ? [
            'mx-auto grid w-full max-w-(--two-columns) grow gap-0',
            drawerHost.placedSide === 'end'
              ? 'grid-cols-[minmax(0,1fr)_var(--column)] pe-24 [grid-template-areas:"main_column"]'
              : 'grid-cols-[var(--column)_minmax(0,1fr)] ps-24 [grid-template-areas:"column_main"]'
          ]
        : 'contents'}
      style:--column="clamp({MIN_COLUMN}rem, min(50% - 1.25rem, 100% - {minWidth + 2.5}rem), 36rem)"
      style:--two-columns="{maxWidth + 36 + PADDINGS}rem"
      style:--column-height="{windowHeight - Math.max(0, headerHeight - scrollY)}px">
      {#if drawers}<DrawerHost side="start" {isNewPage} />{/if}
      <main
        bind:this={main}
        id={mainContentId}
        class="group/main flex min-w-0 flex-grow flex-col items-stretch [grid-area:main]">
        <!-- Video, in an inline-size query container whose width the player's `cqw` sizes resolve against. `isolate` keeps the player's own levels inside it, so that none of them covers what the header raises above the page. A `data-page-banner` stands right under the header, without the gap. -->
        <div
          class="@container isolate flex max-h-dvh w-screen justify-center overflow-hidden transition-all sm:mt-[1.75rem] sm:w-full sm:grow-0 sm:group-has-[[data-page-banner]]/main:mt-0"
          class:!max-h-[0]={!video.show}
          inert={!video.show}
          data-testid="video-container">
          <Video
            bind:this={video.player}
            bind:mode={video.mode}
            onTrack={({ data }) => track('video', data)}
            endTrackingOnNavigate={({ from, to }) => videoNavigationAction(video.retainWithin, from, to) === 'clear'}
            hideControls={['transcript']}
            startMode={appCtx.appSettings.video.startMode}
            waitingLoop={appCtx.appSettings.video.waitingLoop}
            class="transition-opacity {video.show ? '' : 'opacity-0'}" />
        </div>

        <!-- Default slot -->
        {@render children?.()}
      </main>
      {#if drawers}<DrawerHost side="end" {isNewPage} />{/if}
    </div>
  </div>
</div>

<!-- The navigation menu -->
<ModalContainer
  bind:this={menuDialog}
  bind:isOpen={isMenuOpen}
  title={t('common.menu')}
  autofocusId="drawerCloseButton"
  onClose={handleMenuClose}
  class="modal-start">
  <div class="modal-box bg-base-100 h-dvh w-4/5 max-w-sm rounded-none p-0 *:w-full *:max-w-none">
    {@render menu?.()}
  </div>
</ModalContainer>
