import { describe, expect, it, vi } from 'vitest';
import { uploadEntityImage } from './entityImageUpload';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * A client whose Storage upload answers with `error` and whose `storage_has_room` answers with `room`.
 * @param error - The upload's error, or `null`.
 * @param room - What the room is answered with: whether the file fits, or `null` for a failed call.
 * @returns The client and its mocks.
 */
function clientWith(error: unknown = null, room: boolean | null = true) {
  const upload = vi.fn().mockResolvedValue({ data: error ? null : { path: 'uploaded' }, error });
  const from = vi.fn().mockReturnValue({ upload });
  const rpc = vi.fn().mockResolvedValue({ data: room, error: room === null ? { code: '42501' } : null });
  // reason: only the members the helper reaches are stubbed.
  const client = { storage: { from }, rpc } as unknown as SupabaseClient<Database>;
  return { client, from, upload, rpc };
}

describe('uploadEntityImage', () => {
  it('stores the file in public-assets under <project>/<table>/<id>/<uuid>.<ext> and returns that path', async () => {
    const { client, from, upload } = clientWith();
    const file = new File(['x'], 'Portrait.PNG', { type: 'image/png' });

    const path = await uploadEntityImage({ client, projectId: PROJECT_ID, table: 'candidates', id: 'cand-1', file });

    expect(path).toMatch(new RegExp(`^${PROJECT_ID}/candidates/cand-1/[0-9a-f-]{36}\\.png$`));
    expect(from).toHaveBeenCalledWith('public-assets');
    expect(upload).toHaveBeenCalledWith(path, file, { cacheControl: '31536000, immutable', upsert: true });
  });

  it.each([
    ['a slash-bearing name', 'evil.png/../../elsewhere/x'],
    ['a suffix that is not an image extension', 'payload.svg'],
    ['no extension', 'no-extension-here'],
    ['a suffix with URL-significant characters', 'photo.p%3Fng#frag']
  ])('chooses the extension from the known set for %s', async (_case, name) => {
    const { client } = clientWith();

    const path = await uploadEntityImage({
      client,
      projectId: PROJECT_ID,
      table: 'organizations',
      id: 'org-1',
      file: new File(['x'], name)
    });

    expect(path).toMatch(
      new RegExp(`^${PROJECT_ID}/organizations/org-1/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp|gif|avif)$`)
    );
  });

  it('rejects, naming the upload, when Storage refuses it', async () => {
    const { client } = clientWith({ message: 'Bucket full' });

    await expect(
      uploadEntityImage({
        client,
        projectId: PROJECT_ID,
        table: 'candidates',
        id: 'cand-1',
        file: new File(['x'], 'p.jpg')
      })
    ).rejects.toThrow('Image upload failed: Bucket full');
  });

  it.each([
    ['has no room for the file', false, 'StorageFullError'],
    ['has room for it', true, 'Error'],
    ['does not tell', null, 'Error']
  ])('rejects a refused upload by its kind when the account %s', async (_case, room, name) => {
    const { client, rpc } = clientWith({ message: 'denied' }, room);
    const file = new File(['four'], 'p.jpg');

    await expect(
      uploadEntityImage({ client, projectId: PROJECT_ID, table: 'candidates', id: 'cand-1', file })
    ).rejects.toMatchObject({ name });
    expect(rpc).toHaveBeenCalledWith('storage_has_room', { p_project: PROJECT_ID, p_bytes: 4 });
  });
});
