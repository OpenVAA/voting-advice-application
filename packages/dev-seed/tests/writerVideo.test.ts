/**
 * The writer validates the `custom_data.video` of every `questions` and `question_categories` row with the shared `StoredVideoFieldSchema` before it writes anything.
 *
 * A video without caption files must be flagged `noSpeech: true` and carry a `description`; any other caption-less video, or a refused value of any other kind, is a defect of the template. The writer throws before its first write, naming the template, the collection, the row and each refused path.
 *
 * Pattern: the admin client is mocked, as in `writer.test.ts`; no Supabase contact.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Writer } from '../src/writer';

const mockState = vi.hoisted(() => {
  const state: { instance: unknown } = { instance: undefined };
  return state;
});

vi.mock('../src/supabaseAdminClient', () => ({
  supabaseSecretKey: () => 'test-secret-key',
  TEST_PROJECT_ID: '00000000-0000-0000-0000-000000000001',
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
      uploadBrandingAsset: vi.fn(async () => 'mock-branding-path'),
      replaceAppCustomization: vi.fn(async () => undefined),
      listBrandingPaths: vi.fn(async () => []),
      removeBrandingObjects: vi.fn(async () => 0)
    };
    mockState.instance = instance;
    return instance;
  })
}));

/** The `bulkImport` mock of the admin client the last constructed Writer holds. */
function bulkImport(): ReturnType<typeof vi.fn> {
  return (mockState.instance as { bulkImport: ReturnType<typeof vi.fn> }).bulkImport;
}

const BASE_VIDEO = {
  title: { en: 'Video' },
  sources: ['/v.webm'],
  poster: '/v.jpg'
};

describe('Writer validates custom_data.video with StoredVideoFieldSchema before it writes', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.SUPABASE_SECRET_KEY = 'test-secret-key';
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('refuses a question video with neither captions nor noSpeech, naming the template, collection, row and path, and writes nothing', async () => {
    const writer = new Writer();
    const write = writer.write(
      { questions: [{ external_id: 'seed_qu-1', name: { en: 'Q' }, custom_data: { video: { ...BASE_VIDEO } } }] },
      'seed_',
      { templateName: 'video-template' }
    );
    await expect(write).rejects.toThrow(/video-template/);
    await expect(write).rejects.toThrow(/questions row 'seed_qu-1'/);
    await expect(write).rejects.toThrow(/captions/);
    expect(bulkImport()).not.toHaveBeenCalled();
  });

  it('refuses a category video flagged noSpeech without a description, naming question_categories and description', async () => {
    const writer = new Writer();
    const write = writer.write(
      {
        question_categories: [
          {
            external_id: 'seed_qc-1',
            name: { en: 'C' },
            custom_data: { video: { ...BASE_VIDEO, noSpeech: true } }
          }
        ]
      },
      'seed_',
      { templateName: 'video-template' }
    );
    await expect(write).rejects.toThrow(/video-template/);
    await expect(write).rejects.toThrow(/question_categories row 'seed_qc-1'/);
    await expect(write).rejects.toThrow(/description/);
    expect(bulkImport()).not.toHaveBeenCalled();
  });

  it('writes a noSpeech video with a description and a captioned video', async () => {
    const writer = new Writer();
    await writer.write(
      {
        question_categories: [
          {
            external_id: 'seed_qc-1',
            name: { en: 'C' },
            custom_data: { video: { ...BASE_VIDEO, noSpeech: true, description: { en: 'Moving shapes' } } }
          }
        ],
        questions: [
          {
            external_id: 'seed_qu-1',
            name: { en: 'Q' },
            custom_data: { video: { ...BASE_VIDEO, captions: { en: '/v.vtt' } } }
          },
          { external_id: 'seed_qu-2', name: { en: 'Q2' }, custom_data: {} }
        ]
      },
      'seed_',
      { templateName: 'video-template' }
    );
    expect(bulkImport()).toHaveBeenCalledTimes(1);
  });
});
