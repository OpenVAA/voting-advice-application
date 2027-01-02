/**
 * The scrubber that reduces a reported error to the closed vocabulary of {@link WireReport}.
 *
 * The browser runs it before sending, so personal data does not leave the device, and the server runs it again on what arrives, because the client is never trusted. Every function is pure, never throws, and treats a value of the wrong type as absent.
 *
 * ## Messages
 *
 * A message is kept only for the engine error classes of {@link ENGINE_ERROR_TYPES}: the engine composes those from code, while any other class's message is composed by application code, which may interpolate an answer, a name or an address. Only its first line is kept, since an engine message has one. A kept message is redacted in this order, each step replacing what it finds with a placeholder:
 *
 * 1. URLs (`scheme://…`) → `[url]`, so no query or fragment survives;
 * 2. quoted spans (`'…'`, `"…"`, `` `…` ``, `“…”`) → `[value]`, since engines quote the data they echo;
 * 3. email addresses → `[email]`;
 * 4. JWT-shaped tokens → `[token]`;
 * 5. UUIDs → `[id]`;
 * 6. runs of 20 or more of `[A-Za-z0-9+/=_-]` → `[token]`;
 * 7. runs of four or more digits → `[number]`.
 *
 * UUIDs are replaced before the generic run, which would otherwise swallow them. The result is cut to {@link CLIENT_ERROR_MESSAGE_MAX_LENGTH} characters.
 */
import {
  CLIENT_ERROR_FRAME_MAX_LENGTH,
  CLIENT_ERROR_MAX_FRAMES,
  CLIENT_ERROR_MESSAGE_MAX_LENGTH
} from '@openvaa/app-shared';
import { z } from 'zod';
import { ANALYTICS_USAGES } from '#lib/analytics/modes.ts';
import { isPageviewRoute } from '#lib/analytics/pageviewRoutes.ts';
import {
  BUILD_PATTERN,
  CLIENT_ERROR_KINDS,
  ENGINE_ERROR_TYPES,
  ERROR_TYPE_PATTERN,
  FRAME_PATTERN
} from './clientErrorReport';
import type { AnalyticsUsage } from '#lib/analytics/modes.ts';
import type { ClientErrorKind, WireError } from './clientErrorReport';

/** A report reduced to the closed vocabulary: every field has passed its `safe*` function. */
export type ScrubbedReport = {
  /** What raised the report. */
  kind: ClientErrorKind;
  /** The page route id, or `null`. */
  routeId: string | null;
  /** The browser's build id, or `null` when it did not have the form of one. */
  build: string | null;
  /** The status of a navigation error. */
  status?: number;
  /** The error, with its message present only for an engine class. */
  error: WireError;
  /** Present only when the browser allowed the server to forward the report to the analytics provider. */
  forward?: true;
  /** Whose use of the apps the error was met in, when the browser said it. */
  usage?: AnalyticsUsage;
};

/** The outcome of {@link parseWireReport}. */
export type ParsedWireReport = { ok: true; report: ScrubbedReport } | { ok: false };

/**
 * Parse a report body and scrub every field.
 *
 * @param json - The parsed JSON of a request body, of any shape.
 * @returns The scrubbed report, or `{ ok: false }` when the body is outside the vocabulary. Nothing unscrubbed is returned.
 */
export function parseWireReport(json: unknown): ParsedWireReport {
  const parsed = WireReportSchema.safeParse(json);
  if (!parsed.success) return { ok: false };
  const { kind, routeId, build, status, error, forward, usage } = parsed.data;
  const type = safeErrorType(error.type);
  const message = keptMessage(type, error.message);
  const report: ScrubbedReport = {
    kind,
    routeId: safeRouteId(routeId),
    build: safeBuild(build),
    error: { type, ...(message === undefined ? {} : { message }), frames: safeFrames(error.frames) }
  };
  if (status !== undefined) report.status = status;
  if (forward === true) report.forward = true;
  if (usage !== undefined) report.usage = usage;
  return { ok: true, report };
}

/** The longest route id, build id or error type the wire admits before its own pattern is tested. */
const MAX_WIRE_NAME_LENGTH = 256;

/** The longest text the redaction patterns are run over; a longer message is cut first. */
const MAX_REDACTED_INPUT_LENGTH = 2048;

/** The longest frame the wire admits before its pattern is tested. */
const MAX_WIRE_FRAME_LENGTH = 1024;

/** The most frames the wire admits before they are filtered. */
const MAX_WIRE_FRAMES = 20;

/** The wire report the server admits. Every string is capped before any pattern is tested. */
const WireReportSchema = z
  .strictObject({
    kind: z.enum(CLIENT_ERROR_KINDS),
    routeId: z.string().max(MAX_WIRE_NAME_LENGTH).nullable(),
    build: z.string().max(MAX_WIRE_NAME_LENGTH),
    status: z.number().int().min(500).max(599).optional(),
    error: z.strictObject({
      type: z.string().max(MAX_WIRE_NAME_LENGTH),
      message: z.string().max(MAX_REDACTED_INPUT_LENGTH).optional(),
      frames: z.array(z.string().max(MAX_WIRE_FRAME_LENGTH)).max(MAX_WIRE_FRAMES)
    }),
    forward: z.boolean().optional(),
    usage: z.enum(ANALYTICS_USAGES).optional()
  })
  .refine((report) => report.status === undefined || report.kind === 'navigation', {
    message: 'A status belongs to a navigation report only'
  });

/**
 * The error type a report may keep.
 *
 * @param type - The error's class name, of any type.
 * @returns `type` when it is an identifier of at most 64 characters, otherwise `Error`.
 */
export function safeErrorType(type: unknown): string {
  return typeof type === 'string' && ERROR_TYPE_PATTERN.test(type) ? type : 'Error';
}

/**
 * The message a report may keep for an error of the given type.
 *
 * @param type - The error's class name, already passed through {@link safeErrorType}.
 * @param message - The error's message, of any type.
 * @returns The first line of the message, redacted, for an engine error class, otherwise `undefined`. An engine composes a message of one line; further lines can only come from text passed into it.
 */
export function keptMessage(type: string, message: unknown): string | undefined {
  if (!ENGINE_ERROR_TYPES.includes(type) || typeof message !== 'string') return undefined;
  const redacted = redactMessage(message.split('\n', 1)[0]);
  return redacted === '' ? undefined : redacted;
}

/**
 * Redact an error message and cut it to {@link CLIENT_ERROR_MESSAGE_MAX_LENGTH} characters.
 *
 * @param message - The message; a value that is not a string is treated as empty.
 * @returns The redacted message.
 */
export function redactMessage(message: string): string {
  if (typeof message !== 'string') return '';
  let redacted = message.slice(0, MAX_REDACTED_INPUT_LENGTH);
  for (const [pattern, placeholder] of REDACTIONS) redacted = redacted.replace(pattern, placeholder);
  return redacted.slice(0, CLIENT_ERROR_MESSAGE_MAX_LENGTH);
}

const JWT_REDACTION: readonly [RegExp, string] = [/eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/g, '[token]'];
const UUID_REDACTION: readonly [RegExp, string] = [
  /[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}/g,
  '[id]'
];

/** The redaction steps, in the order they run. */
const REDACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[A-Za-z][A-Za-z0-9+.-]*:\/\/\S*/g, '[url]'],
  [/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”/g, '[value]'],
  [/[^\s@]*@[^\s@]+/g, '[email]'],
  JWT_REDACTION,
  UUID_REDACTION,
  [/[A-Za-z0-9+/=_-]{20,}/g, '[token]'],
  [/\d{4,}/g, '[number]']
];

/**
 * The route id a report may keep.
 *
 * @param routeId - A SvelteKit route id, of any type.
 * @returns The id when it is a page route of the apps, otherwise `null`. A route id carries placeholders, never values.
 */
export function safeRouteId(routeId: unknown): string | null {
  return typeof routeId === 'string' && routeId.length <= MAX_WIRE_NAME_LENGTH && isPageviewRoute(routeId)
    ? routeId
    : null;
}

/**
 * The build id a report may keep.
 *
 * @param build - The browser's build id, of any type.
 * @returns The id when it matches {@link BUILD_PATTERN}, otherwise `null`.
 */
export function safeBuild(build: unknown): string | null {
  return typeof build === 'string' && BUILD_PATTERN.test(build) ? build : null;
}

/**
 * The stack frames a report may keep: at most {@link CLIENT_ERROR_MAX_FRAMES}, each at most {@link CLIENT_ERROR_FRAME_MAX_LENGTH} characters and of the form of {@link FRAME_PATTERN}, so only frames of script files. An email, a JWT or a UUID in a kept frame's path is replaced with its placeholder; the result is again of that form, so scrubbing it once more changes nothing.
 *
 * @param frames - The frames, of any type.
 * @returns The kept frames in their order; empty for a value that is not an array.
 */
export function safeFrames(frames: unknown): Array<string> {
  if (!Array.isArray(frames)) return [];
  return frames
    .filter(
      (frame): frame is string =>
        typeof frame === 'string' && frame.length <= CLIENT_ERROR_FRAME_MAX_LENGTH && FRAME_PATTERN.test(frame)
    )
    .slice(0, CLIENT_ERROR_MAX_FRAMES)
    .map(redactFramePath);
}

/**
 * Redact a kept frame with {@link FRAME_REDACTIONS}. Only the text after the function name's space is touched.
 *
 * @param frame - A frame of the form of {@link FRAME_PATTERN}.
 */
function redactFramePath(frame: string): string {
  const at = frame.indexOf(' /');
  let path = frame.slice(at);
  for (const [pattern, placeholder] of FRAME_REDACTIONS) path = path.replace(pattern, placeholder);
  return frame.slice(0, at) + path;
}

/**
 * The redaction steps run over a kept frame. An email is matched within one path segment and needs a character before its `@`, so Vite's `/@fs/` and a scoped package's `/@scope/` are kept. The generic run and digit steps are not used, since they would take build hashes and the directory names of the app's own scripts.
 */
const FRAME_REDACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[^/\s@]+@[^/\s@]+/g, '[email]'],
  JWT_REDACTION,
  UUID_REDACTION
];
