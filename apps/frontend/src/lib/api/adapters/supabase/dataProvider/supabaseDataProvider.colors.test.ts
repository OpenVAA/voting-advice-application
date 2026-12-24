/**
 * `SupabaseDataProvider` hands on the colour of an election or an entity only after the colour reader has parsed it and adjusted it for contrast, on the backgrounds of the project's theme once it has read the customization.
 */

import { describe, expect, test, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { ensureColors } from '#lib/utils/color/ensureColors.ts';
import { STATIC_THEME } from '#lib/utils/color/staticTheme.ts';
import { SupabaseDataProvider } from './supabaseDataProvider';
import type { ResolvedTheme } from '@openvaa/app-shared';
import type { AnyEntityVariantData, ElectionData } from '@openvaa/data';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

vi.mock('#lib/api/utils/parseAnswers.ts', () => ({ parseAnswers: vi.fn() }));

/** What a handed-on colour member is: a hex colour, or the empty string when the stored value was not a colour. */
const HEX_COLOR_OR_EMPTY = /^(#[0-9a-f]{6})?$/;

/** A stored colour that is a hex colour followed by further CSS. */
const STORED_CSS = '#ff0000; background: url(x)';

/** A stored colour with too little contrast on the light background, which the colour reader therefore changes. */
const LOW_CONTRAST = '#ffffff';

/**
 * A provider whose readers return the rows it was constructed with instead of reading the database.
 */
class TestProvider extends SupabaseDataProvider {
  constructor(
    private readonly stored: {
      elections?: Array<ElectionData>;
      entities?: Array<AnyEntityVariantData>;
      customization?: () => Promise<DPDataType['appCustomization']>;
    }
  ) {
    super({
      fetch: vi.fn<typeof fetch>(),
      client: {} as SupabaseClient<SupabaseDatabase>,
      projectId: TEST_PROJECT_ID,
      defaultLocale: 'en'
    });
  }

  protected _getAppCustomization(): Promise<DPDataType['appCustomization']> {
    return this.stored.customization?.() ?? Promise.resolve({});
  }
  protected _getElectionData(): Promise<DPDataType['elections']> {
    return Promise.resolve(this.stored.elections ?? []);
  }
  protected _getEntityData(): Promise<DPDataType['entities']> {
    return Promise.resolve(this.stored.entities ?? []);
  }
}

/**
 * A stored election row.
 * @param color - The row's stored colour, or nothing for a row that stores none.
 */
function storedElection(color?: ElectionData['color']): ElectionData {
  return {
    id: 'election-1',
    name: 'Election',
    constituencyGroupIds: [],
    ...(color === undefined ? {} : { color })
  } as ElectionData;
}

/**
 * A stored organization row.
 * @param color - The row's stored colour.
 */
function storedEntity(color: AnyEntityVariantData['color']): AnyEntityVariantData {
  return { type: 'organization', id: 'organization-1', name: 'Organization', color } as AnyEntityVariantData;
}

describe('SupabaseDataProvider.getElectionData', () => {
  test('an election whose stored colour is a hex colour followed by CSS is handed on with no colour and none of the stored text', async () => {
    const provider = new TestProvider({ elections: [storedElection({ normal: STORED_CSS, dark: STORED_CSS })] });

    const [election] = await provider.getElectionData();

    expect(election.color).toEqual({ normal: '', dark: '' });
    expect(JSON.stringify(election)).not.toContain('background');
  });

  test('an unparsable normal colour beside a good dark one loses the normal colour only', async () => {
    const provider = new TestProvider({ elections: [storedElection({ normal: STORED_CSS, dark: '#ffffff' })] });

    const [election] = await provider.getElectionData();

    expect(election.color).toEqual({ normal: '', dark: '#ffffff' });
  });

  test('a valid election colour is handed on adjusted for contrast, as the same colour of an entity is', async () => {
    const provider = new TestProvider({
      elections: [storedElection({ normal: LOW_CONTRAST })],
      entities: [storedEntity({ normal: LOW_CONTRAST })]
    });

    const [election] = await provider.getElectionData();
    const [entity] = await provider.getEntityData();

    expect(election.color).toEqual(ensureColors({ normal: LOW_CONTRAST }));
    expect(election.color).toEqual(entity.color);
    expect(election.color?.normal).not.toBe(LOW_CONTRAST);
    expect(election.color?.normal).toMatch(HEX_COLOR_OR_EMPTY);
    expect(election.color?.dark).toMatch(HEX_COLOR_OR_EMPTY);
    expect(election.color?.normal).not.toBe('');
    expect(election.color?.dark).not.toBe('');
  });

  test('an election that stores no colour is handed on as it is, with no colour member added', async () => {
    const stored = storedElection();
    const provider = new TestProvider({ elections: [stored] });

    const [election] = await provider.getElectionData();

    expect(election).toBe(stored);
    expect('color' in election).toBe(false);
  });

  test('the other members of an election are handed on unchanged', async () => {
    const stored = { ...storedElection({ normal: '#000000' }), shortName: 'E', date: '2026-01-01' } as ElectionData;
    const provider = new TestProvider({ elections: [stored] });

    const [election] = await provider.getElectionData();

    expect(election).toEqual({ ...stored, color: ensureColors({ normal: '#000000' }) });
  });
});

describe('SupabaseDataProvider colours on the project theme', () => {
  /** A theme whose base-300 is black in the light scheme and white in the dark one. */
  const THEME = {
    light: { ...STATIC_THEME.light, 'base-300': '#000000' },
    dark: { ...STATIC_THEME.dark, 'base-300': '#ffffff' }
  } as ResolvedTheme;
  /** Legible on the static light background but not on the theme's black one. */
  const BLACK = '#000000';

  test("after a customization with a theme, an election colour is adjusted against the theme's base-300", async () => {
    const provider = new TestProvider({
      elections: [storedElection({ normal: BLACK })],
      customization: () => Promise.resolve({ theme: THEME })
    });

    await provider.getAppCustomization();
    const [election] = await provider.getElectionData();

    expect(election.color).toEqual(ensureColors({ normal: BLACK }, { light: '#000000', dark: '#ffffff' }));
    expect(election.color?.normal).not.toBe(BLACK);
  });

  test('after a customization without a theme, an election colour is adjusted against the static base-300', async () => {
    const provider = new TestProvider({ elections: [storedElection({ normal: BLACK })] });

    await provider.getAppCustomization();
    const [election] = await provider.getElectionData();

    expect(election.color).toEqual(ensureColors({ normal: BLACK }));
  });

  test('a failed customization read leaves the static backgrounds', async () => {
    const provider = new TestProvider({
      elections: [storedElection({ normal: BLACK })],
      customization: () => Promise.reject(new Error('unavailable'))
    });

    await expect(provider.getAppCustomization()).rejects.toThrow('unavailable');
    const [election] = await provider.getElectionData();

    expect(election.color).toEqual(ensureColors({ normal: BLACK }));
  });
});
