/**
 * Create the message of a live region for a component, to be called while the component is initialised. A waiting announcement is dropped when the component is destroyed.
 * @param delayMs - How long after the action the message is written.
 * @returns The announcer.
 */
export function createLiveAnnouncer(delayMs = ANNOUNCEMENT_DELAY_MS): LiveAnnouncer {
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
      timer = setTimeout(() => (message = text), delayMs);
    }
  };
}

/**
 * The message of a live region, assertive or polite, that is rendered from the start, and the function that changes it.
 */
export type LiveAnnouncer = {
  /** The text to render inside the live region. */
  readonly message: string;
  /**
   * Announce `text`: empty the region now and write `text` into it after the announcer's delay, so that the same text announced twice in a row is read twice. A later call replaces an announcement still waiting.
   * @param text - The text to announce.
   */
  announce(text: string): void;
};

/**
 * How long after an action its announcement is written into a live region. When the action moves focus, or closes the list of a combobox, a screen reader reads the newly focused control, and VoiceOver drops an announcement written before it has begun to: written after this delay, the announcement follows the start of that reading.
 */
export const ANNOUNCEMENT_DELAY_MS = 1000;

/**
 * How long after the last key press the result of typing is written into a live region. About a second after typing stops, VoiceOver in Safari reads the typed word, and it drops an announcement written at that moment.
 */
export const TYPING_ANNOUNCEMENT_DELAY_MS = 2000;
