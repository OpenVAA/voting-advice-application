/**
 * Unit tests for `edgeEnvLines`, the line list of the Edge file `tests/scripts/e2e-run.sh` writes for the functions it serves.
 *
 * The default list is pinned name by name and value by value, with the template read from the tracked `functions/.env.example`, so a run without `PLAYWRIGHT_EDGE_HOST_MODE` cannot change the functions' environment unnoticed. The host-mode list is the same list followed by the three host-mode lines.
 *
 * Run: yarn test:unit:tests edgeEnvFile
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { edgeEnvLines } from './edgeEnvFile';
import type { EdgeEnvInput } from './edgeEnvFile';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const TEMPLATE = fs
  .readFileSync(path.join(REPO_ROOT, 'apps/supabase/supabase/functions/.env.example'), 'utf8')
  .split('\n');

/** The template's own line for a name. */
function templateLine(name: string): string {
  const line = TEMPLATE.find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`the template has no ${name} line`);
  return line.trim();
}

/** The names of the default Edge file, in order. */
const DEFAULT_NAMES = [
  'IDENTITY_PROVIDER_TYPE',
  'IDENTITY_PROVIDER_DECRYPTION_JWKS',
  'IDENTITY_PROVIDER_JWKS_URI',
  'IDENTITY_PROVIDER_CLIENT_ID',
  'IDENTITY_PROVIDER_ISSUER',
  'IDENTITY_CALLBACK_SERVER_SECRET',
  'PUBLIC_PROJECT_ID',
  'SITE_URL',
  'ASSETS_URL',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_FROM',
  'FUNCTIONS_SECRET_KEY_NAME',
  'FUNCTIONS_PUBLISHABLE_KEY_NAME'
];

const HOST_MODE = { adminOrigin: 'http://admin.localhost:5173' };

const DECRYPTION_JWKS = [{ kty: 'RSA', kid: 'test-enc' }];

function input(overrides: Partial<EdgeEnvInput> = {}): EdgeEnvInput {
  return {
    template: TEMPLATE,
    projectId: '11111111-1111-4111-8111-111111111111',
    siteUrl: 'http://127.0.0.1:5173',
    assetsUrl: 'http://127.0.0.1:54321',
    jwksUri: 'http://host.docker.internal:8777/jwks',
    serverSecret: 'secret-for-the-test',
    provider: { decryptionJwks: DECRYPTION_JWKS, clientId: 'mock-client', issuer: 'https://localhost:9443' },
    ...overrides
  };
}

const namesOf = (lines: ReadonlyArray<string>): Array<string> => lines.map((line) => line.slice(0, line.indexOf('=')));

describe('edgeEnvLines', () => {
  it('writes the default list, name by name and value by value', () => {
    const lines = edgeEnvLines(input());
    expect(namesOf(lines)).toEqual(DEFAULT_NAMES);
    expect(lines).toEqual([
      'IDENTITY_PROVIDER_TYPE=idura-ftn',
      `IDENTITY_PROVIDER_DECRYPTION_JWKS=${JSON.stringify(DECRYPTION_JWKS)}`,
      'IDENTITY_PROVIDER_JWKS_URI=http://host.docker.internal:8777/jwks',
      'IDENTITY_PROVIDER_CLIENT_ID=mock-client',
      'IDENTITY_PROVIDER_ISSUER=https://localhost:9443',
      'IDENTITY_CALLBACK_SERVER_SECRET=secret-for-the-test',
      'PUBLIC_PROJECT_ID=11111111-1111-4111-8111-111111111111',
      'SITE_URL=http://127.0.0.1:5173',
      'ASSETS_URL=http://127.0.0.1:54321',
      templateLine('SMTP_HOST'),
      templateLine('SMTP_PORT'),
      templateLine('SMTP_FROM'),
      templateLine('FUNCTIONS_SECRET_KEY_NAME'),
      templateLine('FUNCTIONS_PUBLISHABLE_KEY_NAME')
    ]);
  });

  it('writes no host-mode line without the opt-in', () => {
    const names = namesOf(edgeEnvLines(input()));
    for (const name of ['PROJECT_RESOLUTION', 'ADMIN_ORIGIN', 'MAIL_REPLY_TO']) expect(names).not.toContain(name);
  });

  it('appends the mode, the Admin App origin and the default contact in host mode', () => {
    const lines = edgeEnvLines(input({ hostMode: HOST_MODE }));
    expect(lines.slice(0, DEFAULT_NAMES.length)).toEqual(edgeEnvLines(input()));
    expect(lines.slice(DEFAULT_NAMES.length)).toEqual([
      'PROJECT_RESOLUTION=host',
      'ADMIN_ORIGIN=http://admin.localhost:5173',
      templateLine('MAIL_REPLY_TO')
    ]);
  });

  it('refuses a template without MAIL_REPLY_TO in host mode only', () => {
    const template = TEMPLATE.filter((line) => !line.startsWith('MAIL_REPLY_TO='));
    expect(namesOf(edgeEnvLines(input({ template })))).toEqual(DEFAULT_NAMES);
    expect(() => edgeEnvLines(input({ template, hostMode: HOST_MODE }))).toThrow(/MAIL_REPLY_TO/);
  });

  it('refuses a template without one of the copied lines', () => {
    const template = TEMPLATE.filter((line) => !line.startsWith('SMTP_FROM='));
    expect(() => edgeEnvLines(input({ template }))).toThrow(/SMTP_FROM/);
  });
});
