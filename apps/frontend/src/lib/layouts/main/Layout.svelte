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

### Accessibility

- The menu is a modal dialog, a `ModalContainer` shown as a sheet at the start edge of the page. Opening it moves focus to the menu's close button (`#drawerCloseButton`), and the page behind it cannot be reached while it is open.
- Escape, a click on the backdrop and `LayoutContext.navigation.close()` close the menu and return focus to the menu button. Escape closes only the topmost dialog, so a modal opened above the menu takes it first.
-->

<script lang="ts">
  import { ModalContainer } from '#lib/components/modal/index.ts';
  import { Video } from '#lib/components/video/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext, videoNavigationAction } from '#lib/contexts/layout/index.ts';
  import Header from './Header.svelte';
  import type { LayoutProps } from './Layout.type';

  let { menuId, isDrawerOpen = $bindable(false), menu, actions, children }: LayoutProps = $props();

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
  navigation.close = closeDrawer;

  /** The menu button in `Header` that opens the drawer. Bound from `Header` so that focus returns to it when the drawer closes. */
  let drawerOpenElement = $state<HTMLButtonElement>();

  /** The dialog that holds the menu. */
  let drawer: ModalContainer | undefined = $state();

  /** Open the drawer. The dialog moves focus to its close button. */
  function openDrawer() {
    if (navigationSettings.current.hide) return;
    drawer?.openModal();
    track('menu_open');
  }

  /** Close the drawer. Its `onClose` returns focus to the menu button. */
  function closeDrawer() {
    if (isDrawerOpen) drawer?.closeModal();
  }

  /** Return focus to the menu button that opened the drawer, so keyboard navigation continues from there (WCAG 2.4.3). */
  function handleDrawerClose() {
    drawerOpenElement?.focus();
  }
</script>

<!-- Skip link for screen readers and keyboard users. -->
<!-- svelte-warning: accepted — the skip link takes tabindex 1 so that it comes before any alerts the layouts inject. -->
<!-- svelte-ignore a11y_positive_tabindex -->
<a href="#{mainContentId}" tabindex="1" class="sr-only focus:not-sr-only">{t('common.skipToMain')}</a>

<div class="flex min-h-dvh w-full flex-col {pageStyles.current.drawer.background}">
  <Header {menuId} {openDrawer} {isDrawerOpen} {actions} bind:drawerOpenElement />
  <main id={mainContentId} class="flex flex-grow flex-col items-stretch">
    <!-- Video, in an inline-size query container whose width the player's `cqw` sizes resolve against. `isolate` keeps the player's own levels inside it, so that none of them covers what the header raises above the page. -->
    <div
      class="@container isolate flex max-h-dvh w-screen justify-center overflow-hidden transition-all sm:mt-[1.75rem] sm:w-full sm:grow-0"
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
</div>

<!-- The navigation menu -->
<ModalContainer
  bind:this={drawer}
  bind:isOpen={isDrawerOpen}
  title={t('common.menu')}
  autofocusId="drawerCloseButton"
  onClose={handleDrawerClose}
  class="modal-start">
  <div class="modal-box bg-base-100 h-dvh w-4/5 max-w-sm rounded-none p-0 *:w-full *:max-w-none">
    {@render menu?.()}
  </div>
</ModalContainer>
