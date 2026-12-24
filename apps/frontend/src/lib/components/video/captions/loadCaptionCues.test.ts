import { describe, expect, it } from 'vitest';
import { cueNodesToText } from './cueText';
import { loadCaptionCues, MAX_CAPTION_BYTES } from './loadCaptionCues';

/**
 * Specification for the guarded caption fetch: a byte cap, an abort signal and an error named after each way it can fail.
 */
const SRT = '1\n00:00:01,000 --> 00:00:02,000\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\nWorld\n';

/** A response whose body is streamed in the given chunks. */
function streamed(chunks: Array<Uint8Array>, init?: ResponseInit): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    }
  });
  return new Response(stream, init);
}

/** A fetch stub that answers every request with the response the factory builds, and rejects a request whose signal has aborted, as `fetch` does. */
function stubFetch(respond: () => Response): typeof fetch {
  return (async (_input: unknown, init?: RequestInit) => {
    init?.signal?.throwIfAborted();
    return respond();
  }) as typeof fetch;
}

/** The name of the error a promise rejects with, or `undefined` when it resolves. */
async function errorNameOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).name;
  }
  return undefined;
}

describe('loadCaptionCues', () => {
  it('fetches, decodes and parses a UTF-8 SRT file', async () => {
    const parsed = await loadCaptionCues('https://example.org/c.srt', {
      signal: new AbortController().signal,
      fetch: stubFetch(() => streamed([new TextEncoder().encode(SRT)]))
    });
    expect(parsed.cues.map((c) => cueNodesToText(c.nodes))).toEqual(['Hello', 'World']);
  });

  it('passes the URL and the signal to fetch', async () => {
    const controller = new AbortController();
    let seen: [unknown, RequestInit | undefined] | undefined;
    const spy = ((input: unknown, init?: RequestInit) => {
      seen = [input, init];
      return Promise.resolve(streamed([new TextEncoder().encode(SRT)]));
    }) as typeof fetch;
    await loadCaptionCues('https://example.org/c.srt', { signal: controller.signal, fetch: spy });
    expect(seen?.[0]).toBe('https://example.org/c.srt');
    expect(seen?.[1]?.signal).toBe(controller.signal);
  });

  it('decodes a windows-1252 body', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('1\n00:00:01,000 --> 00:00:02,000\ncaf'), 0xe9, 0x0a]);
    const parsed = await loadCaptionCues('c.srt', {
      signal: new AbortController().signal,
      fetch: stubFetch(() => streamed([bytes]))
    });
    expect(cueNodesToText(parsed.cues[0].nodes)).toBe('café');
  });

  it('rejects a non-OK response with CaptionHttpError', async () => {
    const result = loadCaptionCues('c.srt', {
      signal: new AbortController().signal,
      fetch: stubFetch(() => streamed([new TextEncoder().encode('Not found')], { status: 404 }))
    });
    expect(await errorNameOf(result)).toBe('CaptionHttpError');
  });

  it('rejects a body over the cap, streamed in chunks, with CaptionTooLargeError', async () => {
    const chunkSize = 64 * 1024;
    const chunks: Array<Uint8Array> = [];
    for (let left = MAX_CAPTION_BYTES + 1; left > 0; left -= chunkSize) {
      chunks.push(new Uint8Array(Math.min(chunkSize, left)).fill(0x61));
    }
    const result = loadCaptionCues('c.srt', {
      signal: new AbortController().signal,
      fetch: stubFetch(() => streamed(chunks))
    });
    expect(await errorNameOf(result)).toBe('CaptionTooLargeError');
  });

  it('accepts a body of exactly the cap', async () => {
    const body = new Uint8Array(MAX_CAPTION_BYTES).fill(0x61);
    const parsed = await loadCaptionCues('c.srt', {
      signal: new AbortController().signal,
      fetch: stubFetch(() => streamed([body]))
    });
    expect(parsed.cues).toEqual([]);
  });

  it('rejects a content-length over the cap with CaptionTooLargeError without reading the body', async () => {
    let pulled = false;
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulled = true;
          controller.close();
        }
      },
      { highWaterMark: 0 }
    );
    const response = new Response(stream, { headers: { 'content-length': String(MAX_CAPTION_BYTES + 1) } });
    const result = loadCaptionCues('c.srt', { signal: new AbortController().signal, fetch: stubFetch(() => response) });
    expect(await errorNameOf(result)).toBe('CaptionTooLargeError');
    expect(pulled).toBe(false);
  });

  it('rejects an aborted signal with the AbortError of the request', async () => {
    const controller = new AbortController();
    controller.abort();
    const result = loadCaptionCues('c.srt', {
      signal: controller.signal,
      fetch: stubFetch(() => streamed([new TextEncoder().encode(SRT)]))
    });
    expect(await errorNameOf(result)).toBe('AbortError');
  });

  it('rejects with the AbortError of the read when the signal aborts during it', async () => {
    const controller = new AbortController();
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('1\n'));
      },
      pull(c) {
        controller.abort();
        c.error(controller.signal.reason);
      }
    });
    const result = loadCaptionCues('c.srt', {
      signal: controller.signal,
      fetch: stubFetch(() => new Response(stream))
    });
    expect(await errorNameOf(result)).toBe('AbortError');
  });

  it('passes the error of a failed request through', async () => {
    const error = new TypeError('Failed to fetch');
    const failing = (() => Promise.reject(error)) as typeof fetch;
    await expect(loadCaptionCues('c.srt', { signal: new AbortController().signal, fetch: failing })).rejects.toBe(
      error
    );
  });
});
