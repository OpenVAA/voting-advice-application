/**
 * How long after an action its announcement is written into a live region. When the action moves focus, or closes the platform's menu of a dropdown, a screen reader reads the newly focused control, and VoiceOver drops an announcement written before it has begun to: written after this delay, the announcement follows the start of that reading.
 */
export const ANNOUNCEMENT_DELAY_MS = 1000;

/**
 * The message of an assertive live region that is rendered from the start, and the function that changes it.
 */
export type LiveAnnouncer = {
  /** The text to render inside the live region. */
  readonly message: string;
  /**
   * Announce `text`: empty the region now and write `text` into it after `ANNOUNCEMENT_DELAY_MS`, so that the same text announced twice in a row is read twice. A later call replaces an announcement still waiting.
   * @param text - The text to announce.
   */
  announce(text: string): void;
};

/**
 * Create the message of a live region for a component, to be called while the component is initialised. A waiting announcement is dropped when the component is destroyed.
 * @returns The announcer.
 */
export function createLiveAnnouncer(): LiveAnnouncer {
  let message = $state('');
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => () => clearTimeout(timer));

  return {
    get message() {
      return message;
    },
    announce(text: string): void {
      clearTimeout(timer);
      message = '';
      timer = setTimeout(() => (message = text), ANNOUNCEMENT_DELAY_MS);
    }
  };
}
