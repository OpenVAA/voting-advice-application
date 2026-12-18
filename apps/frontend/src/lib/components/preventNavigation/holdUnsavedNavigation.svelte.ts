import { log } from '@openvaa/app-shared';
import { onMount } from 'svelte';
import { beforeNavigate, goto } from '$app/navigation';
import { isLeavingUnasked, isNavigationHeld, registerNavigationGuard } from './navigationGuards';
import type { NavigationGuard } from './navigationGuards';

/**
 * Where a navigation the guard held was going: its address and, for a Back or Forward, the number of history entries it moves.
 */
export interface HeldLeave {
  url: URL;
  delta?: number;
}

/**
 * What a page that holds unsaved work tells {@link holdUnsavedNavigation}.
 */
export interface UnsavedNavigationOptions extends NavigationGuard {
  /** Ask whether to leave, for a navigation the guard has cancelled; go on with {@link UnsavedNavigationHold.follow} once the user agrees. */
  ask(leave: HeldLeave): void;
}

/**
 * The guard {@link holdUnsavedNavigation} installs.
 */
export interface UnsavedNavigationHold {
  /** Go on with a held navigation the user agreed to, with the guard asking nothing for it: a Back or Forward with `history.go`, once the browser is back on the page's entry, an address of this origin with `goto`, and any other by loading it. */
  follow(leave: HeldLeave): void;
}

/**
 * Hold navigations away from a page while it holds unsaved work. Call it during component init.
 *
 * While `isActive()`, a navigation in the application is cancelled and handed to `ask`, and closing or reloading the tab gets the browser's own prompt. The guard is registered with `registerNavigationGuard`, so that the logout finds it, and it asks nothing during a navigation made through `leaveUnasked` or while `holdNavigationWhile` holds navigations.
 * @param options - Whether the page holds unsaved work, how to ask about a navigation, and how to keep or discard the work for the logout.
 * @returns The guard, to follow a navigation the user agreed to.
 */
export function holdUnsavedNavigation({
  isActive,
  ask,
  keep,
  discard
}: UnsavedNavigationOptions): UnsavedNavigationHold {
  /** Set while a followed navigation is on its way, so the guard lets it through. */
  let following = false;
  /** Settles once the browser is back on the page's entry after a cancelled Back or Forward, which SvelteKit undoes with a `history.go` of its own; `undefined` when no such undo is pending. A followed Back or Forward waits for it, so that its `delta` counts from the page's entry. */
  let undoingTraversal: Promise<void> | undefined;

  function awaitUndoneTraversal(): Promise<void> {
    const undone = new Promise<void>((resolve) => {
      window.addEventListener(
        'popstate',
        () => {
          if (undoingTraversal === undone) undoingTraversal = undefined;
          resolve();
        },
        { once: true }
      );
    });
    return undone;
  }

  function standsDown(): boolean {
    return isLeavingUnasked() || isNavigationHeld() || !isActive();
  }

  beforeNavigate((navigation) => {
    if (navigation.type === 'leave') return;
    if (following) {
      following = false;
      return;
    }
    if (standsDown()) return;
    navigation.cancel();
    if (navigation.type === 'popstate') undoingTraversal = awaitUndoneTraversal();
    if (!navigation.to) return;
    ask({ url: navigation.to.url, delta: navigation.type === 'popstate' ? navigation.delta : undefined });
  });

  function holdUnload(event: BeforeUnloadEvent): void {
    if (!following && !standsDown()) event.preventDefault();
  }

  onMount(() => {
    window.addEventListener('beforeunload', holdUnload);
    const unregister = registerNavigationGuard({ isActive, keep, discard });
    return () => {
      window.removeEventListener('beforeunload', holdUnload);
      unregister();
    };
  });

  return {
    follow({ url, delta }) {
      following = true;
      if (delta !== undefined) {
        if (undoingTraversal) undoingTraversal.then(() => history.go(delta));
        else history.go(delta);
      } else if (url.origin === window.location.origin)
        goto(url).catch((e) => log.error(`Error following a navigation: ${(e as Error)?.message}`));
      else window.location.assign(url);
    }
  };
}
