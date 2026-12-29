/**
 * Every write of the Admin App is a Command: no page saves by a form action, no other endpoint of its API takes a write, browser code cannot reach the writer, each Command that is declared can be carried out, and one is carried out through the abstract admin writer alone, which knows no database. The sign-in page, the start page, whose reader has no project yet, and a downstream's own pages, which the dispatcher serves, keep their form actions.
 *
 * @vitest-environment node
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_COMMANDS } from '#lib/commands/admin/index.ts';
import { adminCommandHandlers } from '#lib/server/commands/admin/index.ts';
import type { CommandDefinition } from '#lib/commands/index.ts';

const SRC = path.resolve(import.meta.dirname, '../..');

const PAGES_WITH_ACTIONS = [
  'routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/+page.server.ts',
  'routes/admin/login/+page.server.ts',
  'routes/admin/start/+page.server.ts'
];

/** The source files under a directory of `src`, tests left out, by their paths in `src`. */
function sourcesUnder(directory: string): Array<{ file: string; source: string }> {
  return readdirSync(path.join(SRC, directory), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.(?:ts|svelte)$/.test(name) && !/\.(?:test|testUtils)\.ts$/.test(name))
    .map((name) => path.posix.join(directory, name.split(path.sep).join('/')))
    .sort()
    .map((file) => ({ file, source: readFileSync(path.join(SRC, file), 'utf8') }));
}

function filesMatching(sources: ReturnType<typeof sourcesUnder>, pattern: RegExp): Array<string> {
  return sources.filter(({ source }) => pattern.test(source)).map(({ file }) => file);
}

const pages = sourcesUnder('routes/admin');
const browserCode = [...pages, ...sourcesUnder('lib/admin'), ...sourcesUnder('lib/contexts/admin')].filter(
  ({ file }) => !/\.server\.ts$/.test(file)
);

describe('the writes of the Admin App', () => {
  it('are form actions on no page but the sign-in, the start and a downstream’s own', () => {
    const servers = pages.filter(({ file }) => file.endsWith('+page.server.ts'));
    expect(filesMatching(servers, /export (?:const actions\b|\{[^}]*\bactions\b)/)).toEqual(PAGES_WITH_ACTIONS);
  });

  it('are taken by the endpoint of the Commands alone', () => {
    const writing = /export (?:async )?(?:function|const) (?:POST|PUT|PATCH|DELETE|fallback)\b/;
    expect(filesMatching([...pages, ...sourcesUnder('routes/api/admin')], writing)).toEqual([
      'routes/api/admin/[[project=uuid]]/commands/[command]/+server.ts'
    ]);
  });

  it('are made by no browser code itself, but for the subdomain check of a page with form actions', () => {
    expect(filesMatching(browserCode, /\bcreateAdminWriter\b|\bmethod: '(?:POST|PUT|PATCH|DELETE)'/)).toEqual([
      'lib/admin/utils/postAction.ts'
    ]);
    expect(filesMatching(browserCode, /\/postAction\b/)).toEqual([
      'lib/admin/components/subdomainField/SubdomainField.svelte'
    ]);
  });

  it('are posted by every form, so that one sent before the page has started puts nothing in the address', () => {
    const forms = browserCode.flatMap(({ file, source }) =>
      [...source.matchAll(/<form\b(?:(?!<form\b)[\s\S])*?use:commandForm/g)].map(([form]) => ({ file, form }))
    );
    expect(forms.length).toBeGreaterThan(0);
    expect(forms.filter(({ form }) => !form.includes('method="POST"')).map(({ file }) => file)).toEqual([]);
  });
});

describe('the Commands of the Admin App', () => {
  it('each have what carries them out', () => {
    expect(Object.keys(adminCommandHandlers).sort()).toEqual(Object.keys(ADMIN_COMMANDS).sort());
  });

  it('reach the database through the writer they are given, and by no client or request of their own', () => {
    // `index.ts` is what builds the writer from the request.
    const handlers = sourcesUnder('lib/server/commands/admin').filter(({ file }) => !file.endsWith('/index.ts'));
    expect(handlers.length).toBeGreaterThan(0);
    const around =
      /\blocals\b|\bApp\.Locals\b|\bcreate\w*(?:Admin|Data)Writer\b|\bcreateDataProvider\b|supabase|\/adapters\//i;
    expect(filesMatching(handlers, around)).toEqual([]);
  });

  it('say why a connected program is not given one', () => {
    const definitions: Array<[string, CommandDefinition]> = Object.entries(ADMIN_COMMANDS);
    const silent = definitions.filter(([, { programUse }]) => !programUse.tool && programUse.reason.trim() === '');
    expect(silent.map(([name]) => name)).toEqual([]);
  });
});

describe('the abstract admin writer', () => {
  it('names no database it could be stored in', () => {
    const base = sourcesUnder('lib/api/base/adminWriter');
    expect(base.length).toBeGreaterThan(0);
    expect(filesMatching(base, /supabase|postgres|\/adapters\/|\brpc\b|\bSQLSTATE\b/i)).toEqual([]);
  });

  it('is all the Admin App knows of the writer: only the factories name the Supabase classes', () => {
    const outside = ['lib/admin', 'lib/commands', 'lib/contexts/admin', 'lib/server', 'routes'].flatMap(sourcesUnder);
    expect(filesMatching(outside, /\bSupabase\w*AdminWriter\b/)).toEqual([]);
  });
});
