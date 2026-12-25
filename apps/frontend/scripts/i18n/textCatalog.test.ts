/** The catalogue of texts a project can reword, read from the real message files, and the plugin that keeps it on the server. */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readTextCatalog, textCatalogFiles } from './textCatalog';
import { TEXT_CATALOG_MODULE, textCatalog } from '../../vite.textCatalog';

const FRONTEND = path.resolve(import.meta.dirname, '../..');
const PROJECT = 'project.inlang';

describe('readTextCatalog', () => {
  const catalog = readTextCatalog(FRONTEND, PROJECT);
  const { locales } = JSON.parse(fs.readFileSync(path.join(FRONTEND, PROJECT, 'settings.json'), 'utf8'));

  it('has every text in every locale', () => {
    const lacking = Object.entries(catalog).filter(([, { shipped }]) => Object.keys(shipped).length !== locales.length);
    expect(lacking.map(([key]) => key)).toEqual([]);
  });

  it('has the sentences of the account mails, with what a mail takes', () => {
    expect(catalog['accountAccess.signIn.subject']).toMatchObject({
      plain: true,
      maxLength: expect.any(Number),
      singleLine: true
    });
    expect(catalog['dynamic.appName']).toMatchObject({ maxLength: expect.any(Number), singleLine: true });
    expect(catalog['dynamic.appName'].plain).toBeUndefined();
  });

  it('names files that exist', () => {
    expect(textCatalogFiles(FRONTEND, PROJECT).filter((file) => !fs.existsSync(file))).toEqual([]);
  });
});

describe('textCatalog', () => {
  const { resolveId, load } = textCatalog({ frontendDir: FRONTEND, project: PROJECT }) as unknown as {
    resolveId(this: unknown, id: string, importer?: string): string | undefined;
    load(this: unknown, id: string): { code: string } | undefined;
  };

  function contextOf(consumer: 'client' | 'server') {
    return {
      environment: { config: { consumer } },
      addWatchFile: vi.fn(),
      error(message: string): never {
        throw new Error(message);
      }
    };
  }

  it('refuses a client module', () => {
    expect(() => resolveId.call(contextOf('client'), TEXT_CATALOG_MODULE, 'x.svelte')).toThrow(
      /server-only.*x\.svelte/
    );
    expect(resolveId.call(contextOf('client'), './other')).toBeUndefined();
  });

  it('serves the texts to a server module and watches their files', () => {
    const context = contextOf('server');
    const id = resolveId.call(context, TEXT_CATALOG_MODULE)!;
    expect(load.call(context, id)!.code).toMatch(/^export const TEXT_CATALOG = JSON\.parse\(".*"\);$/s);
    expect(context.addWatchFile).toHaveBeenCalled();
  });
});
