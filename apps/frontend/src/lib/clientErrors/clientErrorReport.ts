/**
 * The closed vocabulary of a client error report: the path the browser sends it to, its wire shape, its limits and the patterns every field must pass.
 *
 * The browser and the server share this module, so a report is reduced to the same vocabulary on both sides. It imports nothing server-only and nothing browser-only.
 */
import { API_ROOT } from '../api/base/universalApiRoutes';

/** The same-origin path the browser sends client error reports to. */
export const CLIENT_ERROR_PATH = `${API_ROOT}/client-error`;

/** The most bytes the server reads from one report body; a larger body is refused. */
export const MAX_CLIENT_ERROR_BODY_BYTES = 4096;

/** The most bytes the browser puts in one report. */
export const MAX_CLIENT_ERROR_REPORT_BYTES = 2048;

/** The longest error message kept, after redaction. */
export const MAX_MESSAGE_LENGTH = 300;

/** The most stack frames kept. */
export const MAX_FRAMES = 5;

/** The longest stack frame kept; a longer one is dropped. */
export const MAX_FRAME_LENGTH = 256;

/** How many reports the server's bucket admits in a burst. */
export const CLIENT_ERROR_BUCKET_CAPACITY = 60;

/** How many reports per second refill the server's bucket. */
export const CLIENT_ERROR_REFILL_PER_SECOND = 1;

/** The most reports one page load sends. */
export const MAX_REPORTS_PER_PAGE = 10;

/**
 * How long after `beforeunload` the browser reporter drops what it catches. Leaving a page cancels its pending loads, and WebKit rejects a module import cancelled that way, which is no error of the app. A navigation that does not leave the page, such as a download link, is reported again after this time.
 */
export const LEAVING_WINDOW_MS = 1_000;

/** What raised the report: an uncaught error, an unhandled promise rejection, or an unexpected error while navigating or rendering. */
export const CLIENT_ERROR_KINDS = ['error', 'rejection', 'navigation'] as const;

/** One of {@link CLIENT_ERROR_KINDS}. */
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

/**
 * The error classes whose message is kept. The JavaScript engine composes their messages from code; any other class's message is composed by application code, which may interpolate user data, so it is dropped.
 */
export const ENGINE_ERROR_TYPES: ReadonlyArray<string> = Object.freeze([
  'TypeError',
  'ReferenceError',
  'RangeError',
  'SyntaxError',
  'URIError',
  'EvalError'
]);

/** The form an error type must have to be kept: an identifier of at most 64 characters. */
export const ERROR_TYPE_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;

/** The form a build id must have to be kept. */
export const BUILD_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * The form a stack frame must have to be kept: an optional function name, a space, a path from the origin's root and `:line:column`.
 *
 * The function name holds no space apart from a leading `new ` or `async `, so two words of free text cannot pass as a name. The path admits neither `?` nor `#`, so no query or fragment can travel, and it must end in a script extension, so a frame whose script is the page document, whose path is the page's URL with its locale and route parameters, is not kept. `[` and `]` are admitted for SvelteKit's route file names and the scrubber's own placeholders.
 */
export const FRAME_PATTERN =
  /^(?:(?:new|async) )?[A-Za-z0-9_$.<>]{0,80} \/[A-Za-z0-9_\-./@~%+[\]]{0,140}\.(?:js|mjs|cjs|ts|mts|cts|jsx|tsx|svelte):\d{1,7}:\d{1,7}$/;

/** The message of the log line a client error report becomes. */
export const CLIENT_ERROR_LOG_MESSAGE = 'Client error';

/** The message of the log line that counts the reports refused by the rate limit. */
export const CLIENT_ERROR_DROPPED_LOG_MESSAGE = 'Client error reports dropped';

/** The fields of a reported error. */
export type WireError = {
  /** The error's class name, or `NonError` for a rejection reason that is not an error. */
  type: string;
  /** The error's message, present only for an engine error class. */
  message?: string;
  /** Stack frames, each `functionName path:line:column`. */
  frames: Array<string>;
};

/** The body the browser sends to {@link CLIENT_ERROR_PATH}. */
export type WireReport = {
  /** What raised the report. */
  kind: ClientErrorKind;
  /** The route id of the page, or `null` when it is not a page route of the apps. */
  routeId: string | null;
  /** The browser's build id. */
  build: string;
  /** The status of a navigation error, 500 to 599. */
  status?: number;
  /** The reported error. */
  error: WireError;
  /** Whether the server may forward the report to the analytics provider; absent means it may not. */
  forward?: boolean;
};
