/**
 * The vocabulary of a client error report that the browser's reporter and a support ticket's context share: the kinds of a report and the limits of its message and stack frames.
 */

/** What raised the report: an uncaught error, an unhandled promise rejection, or an unexpected error while navigating or rendering. */
export const CLIENT_ERROR_KINDS = ['error', 'rejection', 'navigation'] as const;

/** One of {@link CLIENT_ERROR_KINDS}. */
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

/** The longest error message kept, after redaction. */
export const CLIENT_ERROR_MESSAGE_MAX_LENGTH = 300;

/** The longest stack frame kept; a longer one is dropped. */
export const CLIENT_ERROR_FRAME_MAX_LENGTH = 256;

/** The most stack frames kept. */
export const CLIENT_ERROR_MAX_FRAMES = 5;
