import type { Attachment } from 'svelte/attachments';
import type { DrawerShape, HostedDrawerPayload } from './drawerHostState.svelte';

export type DrawerPanelProps = {
  /**
   * The payload the panel shows.
   */
  level: HostedDrawerPayload;
  /**
   * The place of the payload among those open, `0` for the lowest.
   */
  index: number;
  /**
   * Whether the panel stands in a column beside the page, rather than over the page.
   */
  isColumn: boolean;
  /**
   * Whether the panel is on top. One that is not is `inert`.
   */
  isTop: boolean;
  /**
   * Whether a panel over the page is in view, rather than on its way in or out.
   */
  isInView: boolean;
  /**
   * The payload's shape, which has no effect in a column.
   */
  shape: DrawerShape;
  /**
   * Called when the user presses the close button.
   */
  onDismiss: () => void;
  /**
   * Called when the payload fails to render. It must not throw.
   */
  onError: (error: unknown) => void;
  /**
   * An attachment put on the panel itself, without the shade it has over a lower one.
   */
  attach?: Attachment<HTMLElement>;
};
