/**
 * The writer's two customization passes.
 *
 * Pass 0c resolves a template's branding asset refs against placeholder paths, computes the font metrics and validates the whole customization with `validateStoredCustomization` before anything is written. Pass 5b uploads each asset, validates again with the real paths, replaces the `customization` column whole and only then removes the project's old branding objects. A row without a `customization` key takes no part in either.
 *
 * Pattern: the admin client is mocked, as in `writerSettingsValidation.test.ts`; no Supabase contact. The assets are the committed branding files.
 */

import { validateStoredCustomization } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveBrandingAssets } from '../src/brandingAssets';
import { Writer } from '../src/writer';
import type { TemplateCustomization } from '../src/brandingAssets';

/** The admin-client methods the writer calls, as mocks. */
interface MockedAdminClient {
  bulkImport: ReturnType<typeof vi.fn>;
  importAnswers: ReturnType<typeof vi.fn>;
  updateAppSettings: ReturnType<typeof vi.fn>;
  selectQuestionExternalIds: ReturnType<typeof vi.fn>;
  selectCandidatesForPortraitUpload: ReturnType<typeof vi.fn>;
  uploadPortrait: ReturnType<typeof vi.fn>;
  updateCandidateImage: ReturnType<typeof vi.fn>;
  setProjectOpenForVoters: ReturnType<typeof vi.fn>;
  uploadBrandingAsset: ReturnType<typeof vi.fn>;
  replaceAppCustomization: ReturnType<typeof vi.fn>;
  listBrandingPaths: ReturnType<typeof vi.fn>;
  removeBrandingObjects: ReturnType<typeof vi.fn>;
}

const PROJECT = '00000000-0000-0000-0000-000000000001';

/** The branding objects the project holds before a write. */
const OLD_PATHS = [`${PROJECT}/project/branding/old-a.svg`, `${PROJECT}/project/branding/old-b.png`];

const mockState = vi.hoisted(() => {
  const state: {
    instance: unknown;
    uploads: number;
    failUploadOf: string | undefined;
    brandingPaths: Array<string>;
  } = {
    instance: undefined,
    uploads: 0,
    failUploadOf: undefined,
    brandingPaths: []
  };
  return state;
});

vi.mock('../src/supabaseAdminClient', () => ({
  TEST_PROJECT_ID: '00000000-0000-0000-0000-000000000001',
  supabaseSecretKey: () => 'test-secret-key',
  // A `function` implementation, not an arrow: Writer calls this with `new`, and an arrow function cannot be constructed.
  SupabaseAdminClient: vi.fn().mockImplementation(function () {
    const instance = {
      bulkImport: vi.fn(async () => ({})),
      importAnswers: vi.fn(async () => undefined),
      updateAppSettings: vi.fn(async () => undefined),
      selectQuestionExternalIds: vi.fn(async () => new Map()),
      selectCandidatesForPortraitUpload: vi.fn(async () => []),
      uploadPortrait: vi.fn(async () => 'mock-path'),
      updateCandidateImage: vi.fn(async () => undefined),
      setProjectOpenForVoters: vi.fn(async () => undefined),
      uploadBrandingAsset: vi.fn(async (_bytes: Uint8Array, ext: string) => {
        if (ext === mockState.failUploadOf) throw new Error(`uploadBrandingAsset: upload of a ${ext} failed: boom`);
        const n = mockState.uploads++;
        return `00000000-0000-0000-0000-000000000001/project/branding/11111111-1111-4111-8111-${String(n).padStart(12, '0')}.${ext}`;
      }),
      replaceAppCustomization: vi.fn(async () => undefined),
      listBrandingPaths: vi.fn(async () => mockState.brandingPaths),
      removeBrandingObjects: vi.fn(async (paths: Array<string>) => paths.length)
    };
    mockState.instance = instance;
    return instance;
  })
}));

/** The admin client the last constructed Writer holds. */
function adminClient(): MockedAdminClient {
  return mockState.instance as MockedAdminClient;
}

/** Asserts that the writer made no write of any kind, entity, settings or branding. */
function expectNothingWritten(): void {
  const client = adminClient();
  for (const method of [
    'bulkImport',
    'importAnswers',
    'uploadPortrait',
    'updateCandidateImage',
    'updateAppSettings',
    'setProjectOpenForVoters',
    'uploadBrandingAsset',
    'replaceAppCustomization',
    'removeBrandingObjects'
  ] as const) {
    expect(client[method], `${method} was not called`).not.toHaveBeenCalled();
  }
}

/** Asserts that the writer touched no branding storage and not the column. */
function expectNoBrandingCall(): void {
  const client = adminClient();
  for (const method of [
    'uploadBrandingAsset',
    'replaceAppCustomization',
    'listBrandingPaths',
    'removeBrandingObjects'
  ] as const) {
    expect(client[method], `${method} was not called`).not.toHaveBeenCalled();
  }
}

const LIGHT = {
  primary: '#2546a8',
  secondary: '#666666',
  accent: '#0a716b',
  neutral: '#333333',
  'base-100': '#ffffff',
  warning: '#a82525'
};

const DARK = {
  primary: '#6887e3',
  secondary: '#8c8c8c',
  accent: '#11a8a0',
  neutral: '#cccccc',
  'base-100': '#000000',
  warning: '#e16060'
};

/** A customization naming every kind of asset, with a palette that passes. */
const BRANDED: TemplateCustomization = {
  theme: { light: LIGHT, dark: DARK },
  font: {
    source: 'upload',
    family: 'E2E Brand Sans',
    style: 'sans',
    faces: [
      { asset: 'brand-400.woff2', weight: 400 },
      { asset: 'brand-700.woff2', weight: 700 }
    ]
  },
  publisherLogo: { asset: 'logo.svg', assetDark: 'logo-dark.svg' },
  favicon: { asset: 'favicon.svg', assetDark: 'favicon-dark.svg' },
  poster: { asset: 'poster.png', assetDark: 'poster-dark.png', alt: { en: 'Poster', fi: 'Juliste' } },
  publisherName: { en: 'E2E Brand' }
};

const ENTITY_ROWS = {
  elections: [{ external_id: 'seed_el-1', name: { en: 'Election' } }]
};

/** The rows of a template whose one settings row carries `customization`. */
function rowsWith(customization: unknown): Record<string, Array<Record<string, unknown>>> {
  return {
    ...ENTITY_ROWS,
    app_settings: [{ external_id: 'settings-1', settings: {}, customization }]
  };
}

describe('Writer customization passes', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.SUPABASE_SECRET_KEY = 'test-secret-key';
    mockState.uploads = 0;
    mockState.failUploadOf = undefined;
    mockState.brandingPaths = OLD_PATHS;
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('makes no branding call for a row without a customization key', async () => {
    await new Writer().write({ ...ENTITY_ROWS, app_settings: [{ external_id: 'settings-1', settings: {} }] }, 'seed_');
    expect(adminClient().bulkImport).toHaveBeenCalledTimes(1);
    expectNoBrandingCall();
  });

  it('replaces the column with {} and removes the old branding objects for an empty customization, uploading nothing', async () => {
    await new Writer().write(rowsWith({}), 'seed_');
    const client = adminClient();
    expect(client.removeBrandingObjects).toHaveBeenCalledTimes(1);
    expect(client.removeBrandingObjects).toHaveBeenCalledWith(OLD_PATHS);
    expect(client.uploadBrandingAsset).not.toHaveBeenCalled();
    expect(client.replaceAppCustomization).toHaveBeenCalledTimes(1);
    expect(client.replaceAppCustomization).toHaveBeenCalledWith({});
  });

  it('uploads each asset once with its extension, replaces the column with the stored object and then removes the old objects', async () => {
    await new Writer().write(rowsWith(BRANDED), 'seed_');
    const client = adminClient();

    expect(client.removeBrandingObjects).toHaveBeenCalledTimes(1);
    expect(client.removeBrandingObjects).toHaveBeenCalledWith(OLD_PATHS);
    expect(client.listBrandingPaths.mock.invocationCallOrder[0]).toBeLessThan(
      client.uploadBrandingAsset.mock.invocationCallOrder[0]
    );
    expect(client.replaceAppCustomization.mock.invocationCallOrder[0]).toBeLessThan(
      client.removeBrandingObjects.mock.invocationCallOrder[0]
    );
    const exts = client.uploadBrandingAsset.mock.calls.map((call) => call[1]).sort();
    expect(exts).toEqual(['png', 'png', 'svg', 'svg', 'svg', 'svg', 'woff2', 'woff2']);
    for (const call of client.uploadBrandingAsset.mock.calls) expect(call[0]).toBeInstanceOf(Uint8Array);

    expect(client.replaceAppCustomization).toHaveBeenCalledTimes(1);
    const stored = client.replaceAppCustomization.mock.calls[0][0];
    expect(() => validateStoredCustomization(stored)).not.toThrow();
    const branding = new RegExp(`^${PROJECT}/project/branding/[0-9a-f-]{36}\\.`);
    expect(stored.publisherLogo.path).toMatch(branding);
    expect(stored.publisherLogo.path).toMatch(/\.svg$/);
    expect(stored.publisherLogo.pathDark).toMatch(/\.svg$/);
    expect(stored.publisherLogo.pathDark).not.toBe(stored.publisherLogo.path);
    expect(stored.favicon.pathDark).toMatch(branding);
    expect(stored.poster.path).toMatch(/\.png$/);
    expect(stored.poster.pathDark).toMatch(/\.png$/);
    expect(stored.poster.alt).toEqual({ en: 'Poster', fi: 'Juliste' });
    expect(stored.font.faces.map((face: { path: string }) => face.path)).toEqual([
      expect.stringMatching(/\.woff2$/),
      expect.stringMatching(/\.woff2$/)
    ]);
    expect(stored.font.faces.map((face: { weight: number }) => face.weight)).toEqual([400, 700]);
    expect(stored.theme).toEqual(BRANDED.theme);
    expect(stored.publisherName).toEqual({ en: 'E2E Brand' });
    for (const image of [stored.publisherLogo, stored.favicon, stored.poster])
      expect(image).not.toHaveProperty('asset');
  });

  it('types a template poster alt as a locale object, as it is stored', () => {
    const stringAlt: TemplateCustomization = {
      // @ts-expect-error -- a template poster's alt is a locale object, not a string
      poster: { asset: 'poster.png', alt: 'Poster' }
    };
    expect(() => validateStoredCustomization({ poster: { path: 'p.png', alt: stringAlt.poster?.alt } })).toThrow(
      /poster\.alt/
    );
  });

  it('writes the font metrics of the regular face with exactly the five fallback-sizing keys', async () => {
    await new Writer().write(rowsWith(BRANDED), 'seed_');
    const stored = adminClient().replaceAppCustomization.mock.calls[0][0];
    expect(Object.keys(stored.font.metrics).sort()).toEqual([
      'ascent',
      'descent',
      'lineGap',
      'unitsPerEm',
      'xWidthAvg'
    ]);
    expect(stored.font.metrics.unitsPerEm).toBeGreaterThan(0);
    expect(stored.font.metrics.xWidthAvg).toBeGreaterThan(0);
    expect(validateStoredCustomization(stored).font).toEqual(stored.font);
  });

  it('refuses a palette that fails contrast, naming the template, the scheme and the ratio, before any write', async () => {
    const failing = { ...BRANDED, theme: { light: { ...LIGHT, primary: '#f0f0f0' }, dark: DARK } };
    const write = new Writer().write(rowsWith(failing), 'seed_', { templateName: 'pale-template' });

    await expect(write).rejects.toThrow(/pale-template/);
    await expect(write).rejects.toThrow(/Refused customization.*theme\.light.*:1/);
    expectNothingWritten();
    expect(adminClient().listBrandingPaths).not.toHaveBeenCalled();
  });

  it('refuses a font with a regular face only, naming font.faces, before any write', async () => {
    const regularOnly = {
      ...BRANDED,
      font: {
        source: 'upload',
        family: 'E2E Brand Sans',
        style: 'sans',
        faces: [{ asset: 'brand-400.woff2', weight: 400 }]
      }
    };
    const write = new Writer().write(rowsWith(regularOnly), 'seed_', { templateName: 'regular-only' });

    await expect(write).rejects.toThrow(/regular-only/);
    await expect(write).rejects.toThrow(/font\.faces/);
    expectNothingWritten();
  });

  it('refuses a missing asset, naming the template and the asset, before any write', async () => {
    const missing = { ...BRANDED, publisherLogo: { asset: 'no-such-logo.svg' } };
    const write = new Writer().write(rowsWith(missing), 'seed_', { templateName: 'missing-asset' });

    await expect(write).rejects.toThrow(/missing-asset/);
    await expect(write).rejects.toThrow(/no-such-logo\.svg/);
    expectNothingWritten();
  });

  it.each(['../writer.ts', 'sub/logo.svg', '..', 'logo.gif'])(
    'refuses the asset name %s before any write',
    async (asset) => {
      const write = new Writer().write(rowsWith({ publisherLogo: { asset } }), 'seed_', { templateName: 'bad-name' });

      await expect(write).rejects.toThrow(/bad-name/);
      await expect(write).rejects.toThrow(asset);
      expectNothingWritten();
    }
  );

  it('names the asset when its upload fails, and leaves the column and the old objects as they are', async () => {
    mockState.failUploadOf = 'png';
    const write = new Writer().write(rowsWith(BRANDED), 'seed_', { templateName: 'upload-fails' });

    await expect(write).rejects.toThrow(/poster\.png/);
    expect(adminClient().replaceAppCustomization).not.toHaveBeenCalled();
    expect(adminClient().removeBrandingObjects).not.toHaveBeenCalled();
  });
});

describe('resolveBrandingAssets: the front-page members', () => {
  const PARTNER_A = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
  const PARTNER_B = '6fa459ea-ee8a-4ca4-894e-db77e160355e';

  /** A `place` that names each file by its asset, counting the calls. */
  function fakePlace(): {
    place: (bytes: Uint8Array, ext: string, asset: string) => Promise<string>;
    calls: Array<string>;
  } {
    const calls: Array<string> = [];
    return {
      calls,
      place: async (_bytes, _ext, asset) => {
        calls.push(asset);
        return `${PROJECT}/project/branding/${asset}`;
      }
    };
  }

  const FRONT_PAGE: TemplateCustomization = {
    poster: { asset: 'poster.png', assetDark: 'poster-dark.png' },
    adminPoster: { asset: 'admin-poster.png', assetDark: 'admin-poster-dark.png', alt: { en: 'Admin poster' } },
    shareImage: { asset: 'share.png', alt: { en: 'Share image' } },
    partnerLogos: [
      {
        id: PARTNER_A,
        asset: 'partner-a.svg',
        assetDark: 'partner-a-dark.svg',
        alt: { en: 'Partner A' },
        href: 'https://example.org/partner-a'
      },
      {
        id: PARTNER_B,
        asset: 'partner-b.png',
        byLocale: { fi: { asset: 'partner-b-fi.png', width: 96 } },
        alt: { en: 'Partner B' }
      }
    ]
  };

  it('places each distinct file once and stores the posters and the partner logos in order', async () => {
    const { place, calls } = fakePlace();
    const stored = await resolveBrandingAssets(
      { ...FRONT_PAGE, contestantPoster: { asset: 'admin-poster.png' } },
      place
    );
    function path(asset: string): string {
      return `${PROJECT}/project/branding/${asset}`;
    }

    expect([...calls].sort()).toEqual(
      [
        'admin-poster-dark.png',
        'admin-poster.png',
        'partner-a-dark.svg',
        'partner-a.svg',
        'partner-b-fi.png',
        'partner-b.png',
        'poster-dark.png',
        'poster.png',
        'share.png'
      ].sort()
    );
    expect(stored.adminPoster).toEqual({
      path: path('admin-poster.png'),
      pathDark: path('admin-poster-dark.png'),
      alt: { en: 'Admin poster' }
    });
    expect(stored.contestantPoster).toEqual({ path: path('admin-poster.png') });
    expect(stored.shareImage).toEqual({ path: path('share.png'), alt: { en: 'Share image' } });
    expect(stored.partnerLogos).toEqual([
      {
        id: PARTNER_A,
        path: path('partner-a.svg'),
        pathDark: path('partner-a-dark.svg'),
        alt: { en: 'Partner A' },
        href: 'https://example.org/partner-a'
      },
      {
        id: PARTNER_B,
        path: path('partner-b.png'),
        byLocale: { fi: { path: path('partner-b-fi.png'), width: 96 } },
        alt: { en: 'Partner B' }
      }
    ]);
    expect(() => validateStoredCustomization(stored)).not.toThrow();
  });

  it.each(['publisherLogo', 'poster'] as const)(
    'uploads the replacement files of the %s and stores them by their paths',
    async (member) => {
      const { place, calls } = fakePlace();
      const customization: TemplateCustomization = {
        [member]: {
          asset: 'poster.png',
          byLocale: { fi: { asset: 'admin-poster.png', assetDark: 'admin-poster-dark.png', width: 96 } }
        }
      };

      const stored = await resolveBrandingAssets(customization, place);

      expect(calls).toEqual(['poster.png', 'admin-poster.png', 'admin-poster-dark.png']);
      expect(stored[member]).toEqual({
        path: `${PROJECT}/project/branding/poster.png`,
        byLocale: {
          fi: {
            path: `${PROJECT}/project/branding/admin-poster.png`,
            pathDark: `${PROJECT}/project/branding/admin-poster-dark.png`,
            width: 96
          }
        }
      });
      expect(() => validateStoredCustomization(stored)).not.toThrow();
    }
  );

  it('refuses a partner asset that could leave the assets directory, naming it', async () => {
    const { place } = fakePlace();
    await expect(
      resolveBrandingAssets({ partnerLogos: [{ id: PARTNER_A, asset: '../x.png' }] }, place)
    ).rejects.toThrow(/'\.\.\/x\.png'/);
  });

  it('refuses a replacement asset with an unsupported extension, naming it', async () => {
    const { place } = fakePlace();
    await expect(
      resolveBrandingAssets(
        { partnerLogos: [{ id: PARTNER_A, asset: 'partner-b.png', byLocale: { fi: { asset: 'partner-b-fi.gif' } } }] },
        place
      )
    ).rejects.toThrow(/'partner-b-fi\.gif'/);
  });
});
