/**
 * The shared read of a project's mail settings, against a stub client.
 */

import { describe, expect, it } from 'vitest';
import { fetchMailSettings } from './mailSettings.ts';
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

    it('holds the branding without its logo when the assets origin is null', async () => {
      const { branding } = await fetchMailSettings(client, PROJECT, null);
      expect(branding?.logo).toBeNull();
      expect(branding?.button?.background).toBe('#6b2d7a');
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
