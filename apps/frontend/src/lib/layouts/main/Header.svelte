<!--@component

# Header component

Defines the global app header. When the actions need the room, the logo shrinks, keeping its proportions, so the header never grows wider than the viewport.

### Dynamic component

Accesses `AppContext` and renders the static `Banner` component with the actions the app's layout supplies.

### Properties

- `actions`: The app's top-bar actions, rendered by `Banner`.

### Settings

- `header.background`: the base shade of the theme behind the header. It is a class over the theme's variables, so it follows the colour scheme in CSS and the first server-rendered paint is final.
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { AppLogo } from '#lib/dynamic-components/appLogo/index.ts';
  import { cn } from '#lib/utils/components.ts';
  import Banner from './Banner.svelte';
  import type { HeaderBackground } from '@openvaa/app-shared';
  import type { Snippet } from 'svelte';

  let {
    menuId,
    openDrawer,
    isDrawerOpen = false,
    drawerOpenElement = $bindable(),
    actions
  }: {
    menuId: string;
    openDrawer: () => void;
    isDrawerOpen?: boolean;
    /** Bindable: the menu button that opens the drawer, so the parent can return focus to it when the drawer closes. */
    drawerOpenElement?: HTMLButtonElement;
    /** The app's top-bar actions, rendered by `Banner`. */
    actions?: Snippet;
  } = $props();

  const ctx = getAppContext();
  const { t } = ctx;

  const { navigationSettings, progress, topBarSettings } = getLayoutContext();

  /** The literal class of each base shade, so that Tailwind finds it. */
  const BACKGROUND_CLASS: Record<HeaderBackground, string> = {
    'base-100': 'bg-base-100',
    'base-200': 'bg-base-200',
    'base-300': 'bg-base-300'
  };
</script>

<!-- `view-transition-name` makes the header a stacking context, which the page after it is painted over: it is raised while an element marked `data-header-overlay` hangs below it. -->
<header
  class="pt-safet relative flex max-h-fit min-h-0 has-[[data-header-overlay]]:z-10"
  style:view-transition-name="persistent-header">
  {#if topBarSettings.current.progress === 'show'}
    <progress
      class="progress progress-primary absolute top-0 left-0 h-2 rounded-none [&::-moz-progress-bar]:rounded-none [&::-webkit-progress-bar]:rounded-none [&::-webkit-progress-value]:rounded-none"
      value={progress.current.current}
      max={progress.max}
      title={t('common.progress')}></progress>
  {/if}
  <div
    class={cn(
      'flex w-full items-center justify-between pr-6 transition-colors duration-500',
      BACKGROUND_CLASS[ctx.appSettings.header.background]
    )}>
    <button
      data-testid="nav-menu-toggle"
      onclick={openDrawer}
      bind:this={drawerOpenElement}
      aria-expanded={isDrawerOpen}
      aria-controls={menuId}
      aria-label={t('common.openMenu')}
      disabled={navigationSettings.current.hide}
      class="btn btn-ghost gap-md text-neutral flex min-w-0 shrink cursor-pointer items-center">
      <Icon name="menu" class={navigationSettings.current.hide ? 'hidden' : undefined} />
      <AppLogo aria-hidden="true" class="min-w-0" />
    </button>
    <Banner {actions} />
  </div>
</header>
