/**
 * Read a request body as UTF-8 text, stopping as soon as it passes a byte cap.
 *
 * It never holds more than `maxBytes` of the body and never trusts `Content-Length`, so a body that declares no length, or a false one, cannot make the server hold more than the cap. A caller that wants to refuse a declared length above the cap without reading checks the header itself first.
 *
 * @param request - The request.
 * @param maxBytes - The most bytes read.
 * @returns The text, 413 when the body is over the cap, or 400 when it cannot be read or is not UTF-8.
 */
export async function readCappedBody(
  request: Request,
  maxBytes: number
): Promise<{ text: string } | { status: 400 | 413 }> {
  if (request.body === null) return { text: '' };
  const reader = request.body.getReader();
  const chunks = new Array<Uint8Array>();
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { status: 400 };
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { status: 400 };
  }
}
