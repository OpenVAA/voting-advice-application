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

  it('carries the offered locales of the answer into the settings', async () => {
    const data = { defaultLocale: 'fi', locales: ['fi', 'en'], overrides: {} };
    const { client } = stubClient({ data, error: null });
    await expect(fetchMailSettings(client, 'project-1')).resolves.toMatchObject({ locales: ['fi', 'en'] });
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
