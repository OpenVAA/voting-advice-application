import { untrack } from 'svelte';
import { closeOnNavigation, drawerHost } from '#lib/components/modal/drawerHost/index.ts';
import { unwrapEntity } from '#lib/utils/entities.ts';
import EntityDetails from './EntityDetails.svelte';
import type { EntityDetailsProps } from './EntityDetails.type';

/**
 * Opens `EntityDetails` for the entity `getEntity` returns in the app's `DrawerHost` while it returns one, and closes it when it returns `undefined` or when the calling component is destroyed.
 *
 * Call it once, at component init. Switching to another entity while the drawer is open updates the open drawer in place rather than reopening it. The content renders from the last defined entity, because the host keeps rendering through its close animation after the getter already returns `undefined` (see spike 034).
 *
 * It takes a getter rather than a value, so a caller passes the reactive read itself and never destructures a context accessor.
 *
 * @param getEntity - Returns the possibly ranked entity to show, or `undefined` while the drawer should be closed.
 * @param onClose - Called when the user dismisses the drawer (close button, backdrop, Escape). A routed caller navigates back here, which makes `getEntity` return `undefined` and closes the drawer.
 * @param options - Optional drawer settings.
 * @param options.testId - The drawer's test id. An unrouted caller passes its own, so specs can tell its drawer from the results drawer. @default 'voter-results-drawer'
 * @param options.excludeTabs - Tabs `EntityDetails` leaves out, e.g. `['children']` where the child cards' links would leave the current flow.
 * @param options.linkParent - Whether the info tab links the nominating party to its results page. Pass `false` where that link would leave the current flow. @default true
 * @param options.closeOnNavigation - Whether any navigation closes the drawer, calling `onClose`. It then closes without its animation, so the dialog is gone before the navigation moves focus to the new page's heading, which cannot take focus behind an open modal. For an unrouted caller; a routed one leaves it off, so its drawer animates and focus returns to the element that opened it. @default false
 * @param options.over - Whether to open over the drawer that is open. @default false
 */
export function openEntityDrawer(
  getEntity: () => MaybeWrappedEntityVariant | undefined,
  onClose: () => void,
  options: {
    testId?: string;
    excludeTabs?: EntityDetailsProps['excludeTabs'];
    linkParent?: EntityDetailsProps['linkParent'];
    closeOnNavigation?: boolean;
    over?: boolean;
  } = {}
): void {
  let latched = $state.raw<MaybeWrappedEntityVariant | undefined>();
  $effect.pre(() => {
    const entity = getEntity();
    if (entity) latched = entity;
  });

  // The payload getters only run once the pre-effect above has latched a defined entity, and the latch is never reset.
  function shownEntity(): MaybeWrappedEntityVariant {
    return latched!;
  }

  const isOpen = $derived(!!getEntity());

  /** The key of the drawer while it is open. */
  let openKey: string | undefined;

  if (options.closeOnNavigation)
    closeOnNavigation(() => {
      if (!openKey) return;
      drawerHost.close(openKey, { instant: true });
      onClose();
    });

  $effect(() => {
    if (!isOpen) return;
    const key = drawerHost.newKey('entity');
    openKey = key;
    untrack(() =>
      drawerHost.open({
        key,
        title: () => unwrapEntity(shownEntity()).entity.name,
        component: EntityDetails,
        props: () => ({
          entity: shownEntity(),
          class: 'min-h-full',
          ...(options.excludeTabs ? { excludeTabs: options.excludeTabs } : {}),
          ...(options.linkParent === undefined ? {} : { linkParent: options.linkParent })
        }),
        onDismiss: onClose,
        over: options.over,
        // The results specs locate the drawer by the default id.
        testId: options.testId ?? 'voter-results-drawer'
      })
    );
    return () => {
      openKey = undefined;
      drawerHost.close(key);
    };
  });
}
