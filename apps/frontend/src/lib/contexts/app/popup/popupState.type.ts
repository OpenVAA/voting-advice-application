import type { PopupQueueItem } from './popupComponent.type';

/**
 * A queue of popup components, read through `current`.
 * The popups are displayed by the layout initiating `AppContext` one at a time.
 */
export type PopupState = {
  /**
   * The first popup component in the queue (the head), or `undefined` when the queue is empty.
   * Read reactively via `popupQueue.current` (rune-native getter; no store bridge).
   */
  readonly current: PopupQueueItem | undefined;
  /**
   * Push a new popup component to the queue.
   * @param item - A `PopupQueueItem` containing the component and its possible props.
   */
  push: (item: PopupQueueItem) => void;
  /**
   * Remove the first popup component from the queue. Usually called internally when the popup is closed.
   */
  shift: () => void;
};
