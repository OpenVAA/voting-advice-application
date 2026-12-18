import { decodeCaptionBytes } from './decodeCaptionBytes';
import { parseCaptions } from './parseCaptions';
import type { ParsedCaptions } from './cue.type';

/** The largest caption file read, in bytes. A larger file is refused. */
export const MAX_CAPTION_BYTES = 1_048_576;

/**
 * Why a caption file could not be loaded.
 * - `http`: the server answered with a non-OK status.
 * - `tooLarge`: the file is larger than `MAX_CAPTION_BYTES`.
 * - `aborted`: the load was aborted through its signal.
 * - `network`: the request or the read failed.
 */
export type CaptionLoadErrorReason = 'http' | 'tooLarge' | 'aborted' | 'network';

/**
 * The error a failed caption load rejects with.
 */
export class CaptionLoadError extends Error {
  /** Why the load failed. */
  readonly reason: CaptionLoadErrorReason;

  /**
   * @param reason - Why the load failed.
   * @param message - A description for the logs.
   */
  constructor(reason: CaptionLoadErrorReason, message: string = reason) {
    super(message);
    this.name = 'CaptionLoadError';
    this.reason = reason;
  }
}

/**
 * Options for `loadCaptionCues`.
 * - `signal`: aborts the request and the read.
 * - `fetch`: the fetch to use, by default the global one.
 */
export type LoadCaptionCuesOptions = {
  signal: AbortSignal;
  fetch?: typeof fetch;
};

/**
 * Fetch a caption file, decode its bytes and parse it into cues.
 *
 * The body is read chunk by chunk and the read stops as soon as it passes `MAX_CAPTION_BYTES`; a `content-length` above the cap is refused before any of the body is read.
 *
 * @param url - The caption file's URL.
 * @param options - The abort signal and an optional fetch.
 * @returns The parsed captions.
 * @throws CaptionLoadError with the reason `http`, `tooLarge`, `aborted` or `network`.
 */
export async function loadCaptionCues(
  url: string,
  { signal, fetch: fetchFn = fetch }: LoadCaptionCuesOptions
): Promise<ParsedCaptions> {
  if (signal.aborted) throw new CaptionLoadError('aborted');
  let response: Response;
  try {
    response = await fetchFn(url, { signal });
  } catch (error) {
    throw toLoadError(error, signal);
  }
  if (signal.aborted) {
    await response.body?.cancel().catch(() => undefined);
    throw new CaptionLoadError('aborted');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new CaptionLoadError('http', `Caption request failed with status ${response.status}`);
  }
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_CAPTION_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    throw new CaptionLoadError('tooLarge');
  }
  const bytes = await readCapped(response, signal);
  return parseCaptions(decodeCaptionBytes(bytes));
}

/** Read the body into one array, stopping past the cap or on abort. */
async function readCapped(response: Response, signal: AbortSignal): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  const { promise: aborted, reject: rejectAborted } = Promise.withResolvers<never>();
  aborted.catch(() => undefined);
  function onAbort(): void {
    rejectAborted(new CaptionLoadError('aborted'));
  }
  signal.addEventListener('abort', onAbort, { once: true });
  if (signal.aborted) onAbort();
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) break;
      size += value.byteLength;
      if (size > MAX_CAPTION_BYTES) throw new CaptionLoadError('tooLarge');
      chunks.push(value);
    }
  } catch (error) {
    reader.cancel().catch(() => undefined);
    throw toLoadError(error, signal);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** The caption load error for anything a request or a read threw. */
function toLoadError(error: unknown, signal: AbortSignal): CaptionLoadError {
  if (error instanceof CaptionLoadError) return error;
  if (signal.aborted) return new CaptionLoadError('aborted');
  return new CaptionLoadError('network', error instanceof Error ? error.message : 'Caption request failed');
}
