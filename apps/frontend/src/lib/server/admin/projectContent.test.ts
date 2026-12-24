import { IMPORT_MAX_ITEMS, PROJECT_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it, vi } from 'vitest';
import { importProject } from './projectContent';

/** A writer whose every read or write would be a mistake. */
const untouched = new Proxy({}, { get: (_, name) => vi.fn(() => Promise.reject(new Error(String(name)))) }) as never;

describe('importProject refuses before it reads the project', () => {
  it('a document of another format', async () => {
    const outcome = await importProject(untouched, { format: 'other', version: 1 }, { locales: ['en'] });
    expect(outcome.type).toBe('invalid');
  });

  it('a document of more items than an import takes', async () => {
    const { format, version } = PROJECT_FORMAT;
    const organizations = Array.from({ length: IMPORT_MAX_ITEMS + 1 }, (_, i) => ({ external_id: `o-${i}` }));
    const outcome = await importProject(untouched, { format, version, organizations }, { locales: ['en'] });
    expect(outcome).toMatchObject({ type: 'invalid', issues: [{ code: 'out_of_range' }] });
  });

  it('a document that is no object', async () => {
    expect((await importProject(untouched, 'text', { locales: ['en'] })).type).toBe('invalid');
  });
});
