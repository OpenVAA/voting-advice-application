/**
 * SupabaseAdminClient branding storage and customization column methods.
 *
 * Pure I/O contract: `@supabase/supabase-js` is mocked and no database or storage is contacted. The mock records the table and storage calls each method makes.
 */

import { STORED_IMAGE_CACHE_CONTROL } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseAdminClient } from '../src/supabaseAdminClient';

const PROJECT_ID = '00000000-0000-0000-0000-0000000000aa';
const ROW_ID = '11111111-1111-4111-8111-111111111111';
const BRANDING_PREFIX = `${PROJECT_ID}/project/branding`;
const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

type Result = { data: unknown; error: unknown };

// Hoisted with the mock below, so the state exists before the client module is imported.
const mockState = vi.hoisted(() => {
  const state: {
    calls: Array<[string, ...Array<unknown>]>;
    singleResults: Array<{ data: unknown; error: unknown }>;
    updateResults: Array<{ data: unknown; error: unknown }>;
    uploadResults: Array<{ data: unknown; error: unknown }>;
    listResults: Array<{ data: unknown; error: unknown }>;
    removeResults: Array<{ data: unknown; error: unknown }>;
  } = { calls: [], singleResults: [], updateResults: [], uploadResults: [], listResults: [], removeResults: [] };
  return state;
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => {
    function next(
      queue: Array<{ data: unknown; error: unknown }>,
      fallback: { data: unknown; error: unknown }
    ): { data: unknown; error: unknown } {
      return queue.shift() ?? fallback;
    }
    function table(name: string) {
      const query = {
        select: (columns: string) => {
          mockState.calls.push(['select', name, columns]);
          return query;
        },
        eq: (column: string, value: unknown) => {
          mockState.calls.push(['eq', column, value]);
          return query;
        },
        single: async () =>
          next(mockState.singleResults, { data: { id: '11111111-1111-4111-8111-111111111111' }, error: null }),
        update: (payload: unknown) => {
          mockState.calls.push(['update', name, payload]);
          return {
            eq: async (column: string, value: unknown) => {
              mockState.calls.push(['eq', column, value]);
              return next(mockState.updateResults, { data: null, error: null });
            }
          };
        }
      };
      return query;
    }
    function bucket(name: string) {
      return {
        upload: async (path: string, bytes: Uint8Array, options: unknown) => {
          mockState.calls.push(['upload', name, path, bytes, options]);
          return next(mockState.uploadResults, { data: { path }, error: null });
        },
        list: async (path: string, options: unknown) => {
          mockState.calls.push(['list', name, path, options]);
          return next(mockState.listResults, { data: [], error: null });
        },
        remove: async (paths: Array<string>) => {
          mockState.calls.push(['remove', name, paths]);
          return next(mockState.removeResults, { data: paths.map((p) => ({ name: p })), error: null });
        }
      };
    }
    return { from: vi.fn(table), storage: { from: vi.fn(bucket) } };
  })
}));

function client(): SupabaseAdminClient {
  return new SupabaseAdminClient('http://localhost', 'key', PROJECT_ID);
}

function callsOf(kind: string): Array<Array<unknown>> {
  return mockState.calls.filter(([k]) => k === kind);
}

beforeEach(() => {
  mockState.calls = [];
  mockState.singleResults = [];
  mockState.updateResults = [];
  mockState.uploadResults = [];
  mockState.listResults = [];
  mockState.removeResults = [];
});

describe('SupabaseAdminClient.uploadBrandingAsset', () => {
  it.each([
    ['woff2', 'font/woff2'],
    ['svg', 'image/svg+xml'],
    ['png', 'image/png']
  ] as const)('uploads a %s under the project branding path with content type %s', async (ext, contentType) => {
    const bytes = new Uint8Array([1, 2, 3]);
    const path = await client().uploadBrandingAsset(bytes, ext);

    expect(path).toMatch(new RegExp(`^${BRANDING_PREFIX}/${UUID_PATTERN}\\.${ext}$`));
    expect(callsOf('upload')).toEqual([
      ['upload', 'public-assets', path, bytes, { contentType, upsert: false, cacheControl: STORED_IMAGE_CACHE_CONTROL }]
    ]);
  });

  it('names each object afresh', async () => {
    const bytes = new Uint8Array([1]);
    const first = await client().uploadBrandingAsset(bytes, 'png');
    const second = await client().uploadBrandingAsset(bytes, 'png');
    expect(first).not.toBe(second);
  });

  it('throws naming the extension and the message when the upload fails', async () => {
    mockState.uploadResults = [{ data: null, error: { message: 'bucket denied' } }];
    await expect(client().uploadBrandingAsset(new Uint8Array([1]), 'svg')).rejects.toThrow(/svg.*bucket denied/);
  });
});

describe('SupabaseAdminClient.replaceAppCustomization', () => {
  it('replaces the customization column of this project row whole', async () => {
    const customization = { theme: { light: { primary: '#123456' } } };
    await client().replaceAppCustomization(customization);

    expect(mockState.calls).toEqual([
      ['select', 'app_settings', 'id'],
      ['eq', 'project_id', PROJECT_ID],
      ['update', 'app_settings', { customization }],
      ['eq', 'id', ROW_ID]
    ]);
  });

  it('throws with the method name and the message when the update fails', async () => {
    mockState.updateResults = [{ data: null, error: { message: 'denied' } } satisfies Result];
    await expect(client().replaceAppCustomization({})).rejects.toThrow(
      'replaceAppCustomization: update failed: denied'
    );
  });

  it('throws with the method name and the message when the row lookup fails', async () => {
    mockState.singleResults = [{ data: null, error: { message: 'no row' } }];
    await expect(client().replaceAppCustomization({})).rejects.toThrow(/^replaceAppCustomization: .*no row/);
    expect(callsOf('update')).toEqual([]);
  });
});

describe('SupabaseAdminClient.getAppCustomization', () => {
  it('returns the stored column of this project row', async () => {
    const customization = { logo: { path: 'x' } };
    mockState.singleResults = [{ data: { customization }, error: null }];

    await expect(client().getAppCustomization()).resolves.toEqual(customization);
    expect(mockState.calls).toEqual([
      ['select', 'app_settings', 'customization'],
      ['eq', 'project_id', PROJECT_ID]
    ]);
  });

  it('returns {} when the column is null', async () => {
    mockState.singleResults = [{ data: { customization: null }, error: null }];
    await expect(client().getAppCustomization()).resolves.toEqual({});
  });

  it('throws with the method name and the message when the read fails', async () => {
    mockState.singleResults = [{ data: null, error: { message: 'boom' } }];
    await expect(client().getAppCustomization()).rejects.toThrow(/^getAppCustomization: .*boom/);
  });
});

describe('SupabaseAdminClient.listBrandingPaths', () => {
  it('lists the project branding prefix and returns full paths', async () => {
    mockState.listResults = [
      { data: [{ name: 'a.woff2' }, { name: '.emptyFolderPlaceholder' }, { name: 'b.svg' }], error: null }
    ];

    await expect(client().listBrandingPaths()).resolves.toEqual([
      `${BRANDING_PREFIX}/a.woff2`,
      `${BRANDING_PREFIX}/b.svg`
    ]);
    expect(callsOf('list')[0].slice(0, 3)).toEqual(['list', 'public-assets', BRANDING_PREFIX]);
  });

  it('returns [] when the prefix does not exist', async () => {
    mockState.listResults = [{ data: null, error: { message: 'Object not found' } }];
    await expect(client().listBrandingPaths()).resolves.toEqual([]);
  });

  it('throws on any other list error', async () => {
    mockState.listResults = [{ data: null, error: { message: 'gateway down' } }];
    await expect(client().listBrandingPaths()).rejects.toThrow(/listBrandingPaths.*gateway down/);
  });
});

describe('SupabaseAdminClient.removeBrandingObjects', () => {
  it('removes every listed path and returns the count', async () => {
    mockState.listResults = [{ data: [{ name: 'a.woff2' }, { name: 'b.png' }], error: null }];

    await expect(client().removeBrandingObjects()).resolves.toBe(2);
    expect(callsOf('remove')).toEqual([
      ['remove', 'public-assets', [`${BRANDING_PREFIX}/a.woff2`, `${BRANDING_PREFIX}/b.png`]]
    ]);
  });

  it('removes only the given paths, without listing', async () => {
    const paths = [`${BRANDING_PREFIX}/old.svg`];

    await client().removeBrandingObjects(paths);
    expect(callsOf('list')).toEqual([]);
    expect(callsOf('remove')).toEqual([['remove', 'public-assets', paths]]);
  });

  it('makes no remove request when nothing is listed', async () => {
    await expect(client().removeBrandingObjects()).resolves.toBe(0);
    expect(callsOf('remove')).toEqual([]);
  });

  it('throws with the message when the remove fails', async () => {
    mockState.listResults = [{ data: [{ name: 'a.woff2' }], error: null }];
    mockState.removeResults = [{ data: null, error: { message: 'denied' } }];
    await expect(client().removeBrandingObjects()).rejects.toThrow(/removeStorageObjects failed: denied/);
  });
});
