/**
 * The part of the `jsdom` API the server uses. The package ships no type declarations of its own.
 */
declare module 'jsdom' {
  /**
   * A DOM implementation with its own window.
   */
  export class JSDOM {
    /**
     * @param html - The initial document.
     */
    constructor(html?: string);
    /** The window of the document, with its DOM interfaces. */
    readonly window: Window & typeof globalThis;
  }
}
