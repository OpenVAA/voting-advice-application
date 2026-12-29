/** @vitest-environment node */
import { describe, expect, it } from 'vitest';
import { decodeCommandBody, encodeCommandBody } from './commandBody';

/** The payload as the server gets it. */
function sent(payload: unknown) {
  const body = encodeCommandBody(payload);
  const headers = typeof body === 'string' ? { 'content-type': 'application/json' } : undefined;
  return decodeCommandBody(new Request('http://localhost/', { method: 'POST', body, headers }));
}

describe('a Command’s body', () => {
  it('carries a payload without files as JSON', async () => {
    const payload = { id: 'a', values: { name: { en: 'Trees' }, open: false }, image: null, list: [1, '2'] };
    expect(encodeCommandBody(payload)).toBe(JSON.stringify(payload));
    expect(await sent(payload)).toEqual(payload);
  });

  it('carries each file at its own place, beside the rest', async () => {
    const light = new File(['light'], 'light.png', { type: 'image/png' });
    const dark = new File(['dark'], 'dark.png', { type: 'image/png' });
    const payload = await sent({ slot: 'logo', files: { light, 'locale.fi.dark': dark }, alt: { en: 'Logo' } });
    expect(payload).toMatchObject({ slot: 'logo', alt: { en: 'Logo' } });
    const { files } = payload as { files: Record<string, File> };
    expect(files.light).toMatchObject({ name: 'light.png', type: 'image/png' });
    expect(await files.light.text()).toBe('light');
    expect(await files['locale.fi.dark'].text()).toBe('dark');
  });

  it('gives null for a file that did not come with the form', async () => {
    const form = new FormData();
    form.set('payload', JSON.stringify({ image: { $file: 0 }, other: { $file: 1, name: 'kept' } }));
    const request = new Request('http://localhost/', { method: 'POST', body: form });
    expect(await decodeCommandBody(request)).toEqual({ image: null, other: { $file: 1, name: 'kept' } });
  });

  it.each([
    ['JSON that does not parse', 'application/json', '{'],
    ['another type', 'text/plain', '{}'],
    ['a form without a payload', 'application/x-www-form-urlencoded', 'a=b']
  ])('is undefined for %s', async (_what, type, body) => {
    const request = new Request('http://localhost/', { method: 'POST', body, headers: { 'content-type': type } });
    expect(await decodeCommandBody(request)).toBeUndefined();
  });

  it.each(['application/json', 'multipart/form-data; boundary=b'])(
    'rejects with the server’s refusal of a body over its limit, sent as %s',
    async (type) => {
      const refusal = { status: 413 };
      const body = new ReadableStream({ start: (controller) => controller.error(refusal) });
      const headers = { 'content-type': type };
      const init: RequestInit & { duplex: 'half' } = { method: 'POST', body, headers, duplex: 'half' };
      await expect(decodeCommandBody(new Request('http://localhost/', init))).rejects.toBe(refusal);
    }
  );
});
