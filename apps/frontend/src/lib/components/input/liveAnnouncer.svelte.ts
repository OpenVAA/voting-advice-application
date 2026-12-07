/**
 * How long after an action its announcement is written into a live region. A screen reader that is still reading a control focus has just moved to drops a polite announcement written at the same moment, as VoiceOver does; written after this delay, it is read after the control.
 */
export const ANNOUNCEMENT_DELAY_MS = 250;

/**
 * The message of a polite live region that is rendered from the start, and the function that changes it.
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
