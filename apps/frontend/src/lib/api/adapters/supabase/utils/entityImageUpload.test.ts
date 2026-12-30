import { describe, expect, it, vi } from 'vitest';
import { uploadEntityFileToSlot, uploadEntityImage, UploadTooLargeError } from './entityImageUpload';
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

describe('uploadEntityFileToSlot', () => {
  const SLOT_PATH = `${PROJECT_ID}/candidates/entity-1/11111111-1111-4111-8111-111111111111.png`;

  /**
   * A client whose slot request answers with `slot` and whose Storage upload succeeds.
   * @param slot - The answer of `request_upload_slot`.
   */
  function slotClient(slot: { data: unknown; error: unknown }) {
    const upload = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
    const rpc = vi.fn().mockResolvedValue(slot);
    // reason: only the members the helper reaches are stubbed.
    const client = {
      rpc,
      storage: { from: vi.fn().mockReturnValue({ upload }) }
    } as unknown as SupabaseClient<Database>;
    return { client, rpc, upload };
  }

  it('asks for a slot for the field and uploads to the path it names, never replacing an object', async () => {
    const { client, rpc, upload } = slotClient({ data: { path: SLOT_PATH, maxBytes: 100 }, error: null });
    const file = new File(['image-data'], 'Photo.PNG', { type: 'image/png' });
    const path = await uploadEntityFileToSlot({
      client,
      entityType: 'candidate',
      id: 'entity-1',
      field: 'image',
      file
    });
    expect(rpc).toHaveBeenCalledWith('request_upload_slot', {
      p_entity_type: 'candidate',
      p_entity_id: 'entity-1',
      p_field: 'image',
      p_extension: 'png'
    });
    expect(upload).toHaveBeenCalledWith(SLOT_PATH, file, { cacheControl: '31536000, immutable', upsert: false });
    expect(path).toBe(SLOT_PATH);
  });

  it('asks for the jpg extension for a name whose suffix is no image extension', async () => {
    const { client, rpc } = slotClient({ data: { path: SLOT_PATH, maxBytes: 100 }, error: null });
    await uploadEntityFileToSlot({
      client,
      entityType: 'organization',
      id: 'entity-1',
      field: 'q-1',
      file: new File(['x'], 'evil.png/../../x')
    });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_field: 'q-1', p_extension: 'jpg' });
  });

  it("refuses a file over the slot's limit before any upload", async () => {
    const { client, upload } = slotClient({ data: { path: SLOT_PATH, maxBytes: 4 }, error: null });
    await expect(
      uploadEntityFileToSlot({
        client,
        entityType: 'candidate',
        id: 'entity-1',
        field: 'image',
        file: new File(['12345'], 'a.png')
      })
    ).rejects.toBeInstanceOf(UploadTooLargeError);
    expect(upload).not.toHaveBeenCalled();
  });

  it('says that the storage is full when that is why Storage refuses the upload', async () => {
    const { client, rpc, upload } = slotClient({ data: { path: SLOT_PATH, maxBytes: 100 }, error: null });
    upload.mockResolvedValue({ data: null, error: { message: 'denied' } });
    rpc.mockImplementation(async (name: string) => ({
      data: name === 'storage_has_room' ? false : { path: SLOT_PATH, maxBytes: 100 },
      error: null
    }));
    await expect(
      uploadEntityFileToSlot({
        client,
        entityType: 'candidate',
        id: 'entity-1',
        field: 'image',
        file: new File(['four'], 'a.png')
      })
    ).rejects.toMatchObject({ name: 'StorageFullError' });
    expect(rpc).toHaveBeenCalledWith('storage_has_room', { p_project: PROJECT_ID, p_bytes: 4 });
  });

  it.each([
    [
      'the database refuses the slot',
      { data: null, error: { message: 'no' } },
      /^Image upload failed: no upload slot$/
    ],
    [
      'the answer is no slot',
      { data: { path: '' }, error: null },
      /^The answer of request_upload_slot did not match its schema at: path, maxBytes$/
    ]
  ])('uploads nothing when %s', async (_case, slot, message) => {
    const { client, upload } = slotClient(slot);
    await expect(
      uploadEntityFileToSlot({
        client,
        entityType: 'candidate',
        id: 'entity-1',
        field: 'image',
        file: new File(['x'], 'a.png')
      })
    ).rejects.toThrow(message);
    expect(upload).not.toHaveBeenCalled();
  });
});
