import { decodeCaptionBytes } from './decodeCaptionBytes';
import { parseCaptions } from './parseCaptions';
import type { ParsedCaptions } from './cue.type';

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
 * @throws A `CaptionHttpError` or `CaptionTooLargeError` from {@link captionError}, or whatever the request or the read rejects with: an `AbortError` when the signal aborts, a `TypeError` when the network fails.
 */
export async function loadCaptionCues(
  url: string,
  { signal, fetch: fetchFn = fetch }: LoadCaptionCuesOptions
): Promise<ParsedCaptions> {
  const response = await fetchFn(url, { signal });
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw captionError('CaptionHttpError');
  }
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_CAPTION_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    throw captionError('CaptionTooLargeError');
  }
  const bytes = await readCapped(response);
  return parseCaptions(decodeCaptionBytes(bytes));
}

/** The largest caption file read, in bytes. A larger file is refused. */
export const MAX_CAPTION_BYTES = 1_048_576;

/**
 * The names of the errors a caption file is reported under.
 * - `CaptionHttpError`: the server answered with a non-OK status.
 * - `CaptionTooLargeError`: the file is larger than `MAX_CAPTION_BYTES`.
 * - `CaptionNetworkError`: the request or the read failed.
 * - `CaptionTruncatedError`: the file was cut at a parse limit.
 * - `CaptionFileEmpty`: the file holds no cues.
 */
export type CaptionErrorName =
  'CaptionHttpError' | 'CaptionTooLargeError' | 'CaptionNetworkError' | 'CaptionTruncatedError' | 'CaptionFileEmpty';

/**
 * An error named after what went wrong with a caption file. It has no message, because the client error reporter keeps only the name of such an error.
 * @param name - The error's name.
 */
export function captionError(name: CaptionErrorName): Error {
  return Object.assign(new Error(), { name });
}

/** Read the body into one array, stopping past the cap. */
async function readCapped(response: Response): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_CAPTION_BYTES) throw captionError('CaptionTooLargeError');
      chunks.push(value);
    }
  } catch (error) {
    reader.cancel().catch(() => undefined);
    throw error;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
