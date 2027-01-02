/** The preview links' handlers: the address a made link is told with, and what each refusal becomes. */

import { describe, expect, it, vi } from 'vitest';
import { createPreviewLink, removePreviewLink } from './previewLinks';

const OPTIONS = { name: 'The board', days: 7 } as const;

describe('createPreviewLink', () => {
  it('answers the address of the link on the origin of the apps', async () => {
    const writer = {
      createPreviewLink: vi.fn().mockResolvedValue({ type: 'success', id: 'l1', secret: 's3', expiresAt: 'later' })
    };
    expect(await createPreviewLink(writer, 'https://p.example', OPTIONS)).toEqual({
      type: 'created',
      href: 'https://p.example/preview/s3',
      expiresAt: 'later'
    });
    expect(writer.createPreviewLink).toHaveBeenCalledExactlyOnceWith('The board', 7);
  });

  it('answers an absolute address on the one origin of a `single` mode deployment', async () => {
    const writer = {
      createPreviewLink: vi.fn().mockResolvedValue({ type: 'success', id: 'l1', secret: 's3', expiresAt: 'later' })
    };
    expect(await createPreviewLink(writer, 'http://localhost:5173', OPTIONS)).toMatchObject({
      href: 'http://localhost:5173/preview/s3'
    });
  });

  it('makes no link for a project with no address', async () => {
    const writer = { createPreviewLink: vi.fn() };
    expect(await createPreviewLink(writer, null, OPTIONS)).toMatchObject({ status: 409, data: { type: 'no-address' } });
    expect(writer.createPreviewLink).not.toHaveBeenCalled();
  });

  it.each([
    ['preview-link-limit', 422],
    ['feature-not-allowed', 409],
    ['invalid', 400],
    ['forbidden', 403],
    ['failure', 500]
  ] as const)('answers %s with %i', async (type, status) => {
    const writer = { createPreviewLink: vi.fn().mockResolvedValue({ type }) };
    expect(await createPreviewLink(writer, 'https://p.example', OPTIONS)).toMatchObject({ status });
  });
});

describe('removePreviewLink', () => {
  it('answers withdrawn whether or not the link was there, and 403 for a refusal', async () => {
    const writer = { removePreviewLink: vi.fn().mockResolvedValue({ type: 'success', removed: false }) };
    expect(await removePreviewLink(writer, 'l1')).toEqual({ type: 'withdrawn' });
    writer.removePreviewLink.mockResolvedValue({ type: 'forbidden' });
    expect(await removePreviewLink(writer, 'l1')).toMatchObject({ status: 403 });
  });
});
