/**
 * The anonymous voter-open lookup: what an anonymous visitor's settings say about the voter app, closed on any failure, and one fresh provider per lookup.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anonVoterAppOpenLookup, lookupVoterAppOpen } from './voterAppOpenLookup';

const constructed = vi.hoisted(() => new Array<{ config: unknown; getAppSettings: () => Promise<unknown> }>());

vi.mock('$lib/supabase/anon', () => ({
  createSupabaseAnonClient: vi.fn(({ fetch }: { fetch: Fetch }) => ({ anon: true, fetch }))
}));

vi.mock('../dataProvider/supabaseDataProvider', () => ({
  SupabaseDataProvider: class {
    config: unknown;
    constructor(config: unknown) {
      this.config = config;
      constructed.push(this as unknown as { config: unknown; getAppSettings: () => Promise<unknown> });
    }
    getAppSettings(): Promise<unknown> {
      return Promise.resolve({});
    }
  }
}));

/** A stand-in provider answering `settings`. */
function providerAnswering(settings: unknown): { getAppSettings: () => Promise<never> } {
  return { getAppSettings: () => Promise.resolve(settings as never) };
}

describe('lookupVoterAppOpen', () => {
  it('answers open for settings with no access root', async () => {
    expect(await lookupVoterAppOpen(providerAnswering({}))).toBe(true);
  });

  it('answers open for an access root that closes nothing', async () => {
    expect(await lookupVoterAppOpen(providerAnswering({ access: { voterApp: true, underMaintenance: false } }))).toBe(
      true
    );
  });

  it('answers closed when the voter app is switched off, which is also what a closed project answers', async () => {
    expect(await lookupVoterAppOpen(providerAnswering({ access: { voterApp: false } }))).toBe(false);
  });

  it('answers closed under maintenance', async () => {
    expect(await lookupVoterAppOpen(providerAnswering({ access: { underMaintenance: true } }))).toBe(false);
  });

  it('answers closed when the settings cannot be read', async () => {
    expect(await lookupVoterAppOpen({ getAppSettings: () => Promise.reject(new Error('down')) })).toBe(false);
  });
});

describe('anonVoterAppOpenLookup', () => {
  beforeEach(() => {
    constructed.length = 0;
  });

  it('builds a fresh provider over an anonymous client on every lookup, and none before', async () => {
    const fetch = vi.fn() as unknown as Fetch;
    const lookup = anonVoterAppOpenLookup({ fetch });
    expect(constructed).toHaveLength(0);

    expect(await lookup()).toBe(true);
    expect(await lookup()).toBe(true);

    expect(constructed).toHaveLength(2);
    expect(constructed[0]).not.toBe(constructed[1]);
    expect(constructed[0].config).toStrictEqual({ fetch, client: { anon: true, fetch } });
  });
});
