/**
 * The shared read of a project's mail settings, against a stub client, and its fallback.
 */

import { describe, expect, it } from 'vitest';
import { fetchMailSettings, mailSettingsOrEmpty } from './mailSettings.ts';
import { EMPTY_MAIL_SETTINGS, parseMailSettings } from './mailTemplates.ts';
import type { SupabaseClient } from './clients.ts';

/** A client whose `rpc` records its call and answers with the given result. */
function stubClient(result: { data: unknown; error: unknown }): {
  client: Pick<SupabaseClient, 'rpc'>;
  calls: Array<[string, unknown]>;
} {
  const calls: Array<[string, unknown]> = [];
  const client = {
    rpc(fn: string, args: unknown) {
      calls.push([fn, args]);
      return Promise.resolve(result);
    }
  } as unknown as Pick<SupabaseClient, 'rpc'>;
  return { client, calls };
}

describe('fetchMailSettings', () => {
  it('calls account_access_mail_settings with the project id under its SQL parameter name', async () => {
    const { client, calls } = stubClient({ data: null, error: null });
    await fetchMailSettings(client, 'project-1');
    expect(calls).toEqual([['account_access_mail_settings', { p_project_id: 'project-1' }]]);
  });

  it('parses the answer', async () => {
    const data = { defaultLocale: 'fi', overrides: { 'dynamic.appName': { fi: 'Vaalikone' } } };
    const { client } = stubClient({ data, error: null });
    await expect(fetchMailSettings(client, 'project-1')).resolves.toEqual(parseMailSettings(data));
  });

  it('carries the offered locales of the answer into the settings', async () => {
    const data = { defaultLocale: 'fi', locales: ['fi', 'en'], overrides: {} };
    const { client } = stubClient({ data, error: null });
    await expect(fetchMailSettings(client, 'project-1')).resolves.toMatchObject({ locales: ['fi', 'en'] });
  });

  describe('of a project with a stored logo and button colour', () => {
    const PROJECT = '7d3c1a52-4b6e-4f0a-9c1d-2e8f5a6b7c80';
    const PATH = `${PROJECT}/project/branding/a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d.png`;
    const { client } = stubClient({
      data: { branding: { lightTheme: { primary: '#6b2d7a' }, lightLogoPath: PATH } },
      error: null
    });

    it('holds the branding when an assets origin is given', async () => {
      const { branding } = await fetchMailSettings(client, PROJECT, 'https://abc.supabase.co');
      expect(branding?.logo?.url).toBe(`https://abc.supabase.co/storage/v1/object/public/public-assets/${PATH}`);
      expect(branding?.button?.background).toBe('#6b2d7a');
    });

    it('holds the logo of each locale that has its own beside the default one', async () => {
      const fiPath = PATH.replace('a1b2c3d4', 'b2c3d4e5');
      const localized = stubClient({
        data: { branding: { lightTheme: null, lightLogoPath: PATH, lightLogoPathByLocale: { fi: fiPath } } },
        error: null
      });
      const { branding } = await fetchMailSettings(localized.client, PROJECT, 'https://abc.supabase.co');
      expect(branding?.logo?.url).toContain(`/${PATH}`);
      expect(branding?.logoByLocale).toEqual({
        fi: { url: `https://abc.supabase.co/storage/v1/object/public/public-assets/${fiPath}` }
      });
    });

    it('holds the branding without its logo when the assets origin is null', async () => {
      const { branding } = await fetchMailSettings(client, PROJECT, null);
      expect(branding?.logo).toBeNull();
      expect(branding?.button?.background).toBe('#6b2d7a');
    });

    it('holds each project’s own logo and colours on the one assets origin, and no logo stored under another project', async () => {
      const OTHER = '0a9b8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d';
      const OTHER_PATH = `${OTHER}/project/branding/b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e.webp`;
      const other = stubClient({
        data: { branding: { lightTheme: { primary: '#004d40' }, lightLogoPath: OTHER_PATH } },
        error: null
      });
      const own = await fetchMailSettings(client, PROJECT, 'https://abc.supabase.co');
      const others = await fetchMailSettings(other.client, OTHER, 'https://abc.supabase.co');
      expect(own.branding?.logo?.url).toContain(`/${PATH}`);
      expect(others.branding?.logo?.url).toBe(
        `https://abc.supabase.co/storage/v1/object/public/public-assets/${OTHER_PATH}`
      );
      expect([own.branding?.button?.background, others.branding?.button?.background]).toEqual(['#6b2d7a', '#004d40']);
      const foreign = await fetchMailSettings(other.client, PROJECT, 'https://abc.supabase.co');
      expect(foreign.branding?.logo).toBeNull();
    });

    it('holds no branding when no assets origin is given', async () => {
      await expect(fetchMailSettings(client, PROJECT)).resolves.toMatchObject({ branding: null });
    });
  });

  it('reads an answer of another shape as the empty settings', async () => {
    const { client } = stubClient({ data: 'unexpected', error: null });
    await expect(fetchMailSettings(client, 'project-1')).resolves.toEqual(EMPTY_MAIL_SETTINGS);
  });

  it('throws the client error', async () => {
    const error = new Error('denied');
    const { client } = stubClient({ data: null, error });
    await expect(fetchMailSettings(client, 'project-1')).rejects.toBe(error);
  });
});

describe('mailSettingsOrEmpty', () => {
  it('answers the settings read, and logs nothing', async () => {
    const lines: Array<unknown> = [];
    const settings = { ...EMPTY_MAIL_SETTINGS, senderName: 'Project One' };
    const deps = { log: (...args: Array<unknown>) => void lines.push(args) };
    await expect(mailSettingsOrEmpty(deps, async () => settings)).resolves.toBe(settings);
    expect(lines).toEqual([]);
  });

  it('answers the empty settings when the read fails, and writes one line with the name and code of the failure', async () => {
    const lines: Array<unknown> = [];
    const deps = { log: (...args: Array<unknown>) => void lines.push(args) };
    const refusal = Object.assign(new Error('denied to c@p1.example'), { code: 'PGRST301' });
    await expect(mailSettingsOrEmpty(deps, () => Promise.reject(refusal))).resolves.toBe(EMPTY_MAIL_SETTINGS);
    expect(lines).toEqual([
      ['the mail settings could not be read; the defaults are used', { name: 'Error', code: 'PGRST301' }]
    ]);
  });

  it('answers the empty settings even when the logger throws', async () => {
    const deps = {
      log: () => {
        throw new Error('log down');
      }
    };
    await expect(mailSettingsOrEmpty(deps, () => Promise.reject(new Error('x')))).resolves.toBe(EMPTY_MAIL_SETTINGS);
  });
});
