/**
 * The capped body reader: what it returns for a body within the cap, past it, undecodable or broken, and that it stops reading at the cap.
 *
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';
import { readCappedBody } from './readCappedBody';

/** The cap every case reads with. */
const CAP = 16;

/**
 * A POST request whose body is the given stream, declaring no length.
 *
 * @param body - The body stream.
 */
function streamed(body: ReadableStream<Uint8Array>): Request {
  return new Request('https://vaa.example.org/api/x', { method: 'POST', body, duplex: 'half' } as RequestInit);
}

/**
 * A stream that yields the given chunks and records whether it was cancelled.
 *
 * @param chunks - The chunks, in order.
 */
function chunkStream(chunks: ReadonlyArray<Uint8Array>) {
  const cancel = vi.fn();
  let index = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < chunks.length) controller.enqueue(chunks[index++]);
      else controller.close();
    },
    cancel
  });
  return { stream, cancel };
}

describe('readCappedBody', () => {
  it('returns the text of a body within the cap', async () => {
    const request = new Request('https://vaa.example.org/api/x', { method: 'POST', body: 'äbcdefghi' });
    expect(new TextEncoder().encode('äbcdefghi').byteLength).toBe(10);
    expect(await readCappedBody(request, CAP)).toEqual({ text: 'äbcdefghi' });
  });

  it('answers 413 for a streamed body over the cap with no declared length, and cancels the reader', async () => {
    const { stream, cancel } = chunkStream([
      new Uint8Array(10).fill(97),
      new Uint8Array(7).fill(97),
      new Uint8Array(100)
    ]);
    const request = streamed(stream);
    expect(request.headers.get('content-length')).toBeNull();
    expect(await readCappedBody(request, CAP)).toEqual({ status: 413 });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('answers 400 for a body that is not UTF-8', async () => {
    const request = new Request('https://vaa.example.org/api/x', {
      method: 'POST',
      body: new Uint8Array([0x61, 0xff, 0xfe])
    });
    expect(await readCappedBody(request, CAP)).toEqual({ status: 400 });
  });

  it('returns empty text for a request with no body', async () => {
    const request = new Request('https://vaa.example.org/api/x', { method: 'POST' });
    expect(request.body).toBeNull();
    expect(await readCappedBody(request, CAP)).toEqual({ text: '' });
  });

  it('answers 400 for a stream that errors mid-read', async () => {
    let sent = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (!sent) {
          sent = true;
          controller.enqueue(new Uint8Array([97]));
        } else controller.error(new Error('broken'));
      }
    });
    expect(await readCappedBody(streamed(stream), CAP)).toEqual({ status: 400 });
  });
});
