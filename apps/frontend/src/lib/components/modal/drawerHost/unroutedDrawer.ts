import { onDestroy } from 'svelte';
import { closeOnNavigation } from './closeOnNavigation';
import { drawerHost } from './drawerHostState.svelte';
import type { DrawerPayload } from './drawerHostState.svelte';

/** A drawer of one opener, which is not in the URL. */
export interface UnroutedDrawer {
  /** Open the drawer, or give the open one another payload. */
  open: <TProps extends object>(payload: Omit<DrawerPayload<TProps>, 'key'>) => void;
  /** Close the drawer when it is open. The options are those of `drawerHost.close`. */
  close: (options?: { instant?: boolean }) => void;
}

/**
 * Prepares a drawer that closes on navigation, as `closeOnNavigation` describes, and with the component that opened it. Call it once, at component init.
 * @param prefix - The start of the drawer's key, which names its opener.
 */
export function unroutedDrawer(prefix: string): UnroutedDrawer {
  const key = drawerHost.newKey(prefix);

  function close(options?: { instant?: boolean }): void {
    drawerHost.close(key, options);
  }

  closeOnNavigation(() => close({ instant: true }));
  onDestroy(() => close());

  return {
    open: (payload) => drawerHost.open({ ...payload, key }),
    close
  };
}
