/**
 * What a caller of a Voter App or Contestant App address is shown is decided by the app's view controller (`#lib/voterFlow`, `#lib/contestantFlow`), written against the kernel in `#lib/flow`. No load, page or layout of the two apps redirects or moves the user on a rule of its own; the files listed here still do, and each list only shrinks.
 *
 * @vitest-environment node
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { filesMatching, sourcesUnder } from './sources.testUtils';

const SRC = path.resolve(import.meta.dirname, '../..');
function sources(directory: string): ReturnType<typeof sourcesUnder> {
  return existsSync(path.join(SRC, directory)) ? sourcesUnder(directory) : [];
}

const APP_ROUTES = ['routes/(voters)', 'routes/contestant'].flatMap(sources);
const ROUTE_FILE = /\/\+(?:page|layout)(?:\.server)?\.(?:ts|svelte)$/;

/** A call of SvelteKit's `redirect`. */
const REDIRECT = /(?<![\w$.])redirect\s*\(/;
/** A call of SvelteKit's `goto`. */
const GOTO = /(?<![\w$.])goto\s*\(/;

/** The loads that answer with a redirect they decide themselves. */
const LOADS_THAT_REDIRECT = [
  'routes/(voters)/(located)/+layout.ts',
  'routes/(voters)/(located)/results/[[electionTab]]/+layout.ts',
  'routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]/+page.ts',
  'routes/(voters)/+layout.ts',
  'routes/(voters)/constituencies/+page.ts',
  'routes/(voters)/elections/+page.ts',
  'routes/(voters)/nominations/+layout.ts',
  'routes/contestant/(protected)/+layout.server.ts',
  'routes/contestant/(protected)/+page.server.ts',
  'routes/contestant/(protected)/[...page=contestantEntityPage]/+page.server.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/+layout.server.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/preview/+page.server.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/+layout.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/constituencies/+page.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.ts',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.ts',
  'routes/contestant/register/code/sign-in/+page.server.ts'
];

/** The pages and layouts that move the user with `goto` themselves. */
const PAGES_THAT_MOVE = [
  'routes/(voters)/(located)/+layout.svelte',
  'routes/(voters)/(located)/questions/+layout.svelte',
  'routes/(voters)/(located)/questions/+page.svelte',
  'routes/(voters)/(located)/questions/category/[categoryId]/+page.svelte',
  'routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte',
  'routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/+layout.svelte',
  'routes/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]/+page.svelte',
  'routes/(voters)/constituencies/+page.svelte',
  'routes/(voters)/elections/+page.svelte',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/preview/+page.svelte',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/constituencies/+page.svelte',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.svelte',
  'routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.svelte',
  'routes/contestant/email-sent/+page.svelte',
  'routes/contestant/login/+page.svelte',
  'routes/contestant/register/+page.svelte',
  'routes/contestant/register/code/email/+page.svelte',
  'routes/contestant/register/code/sign-in/+page.svelte'
];

describe('the routes of the Voter App and the Contestant App', () => {
  const routeFiles = APP_ROUTES.filter(({ file }) => ROUTE_FILE.test(file));

  it('are read by the guard', () => {
    expect(routeFiles.length).toBeGreaterThan(40);
  });

  it('redirect in no load but the listed ones', () => {
    expect(filesMatching(routeFiles, REDIRECT)).toEqual([...LOADS_THAT_REDIRECT].sort());
  });

  it('move the user in no page or layout but the listed ones', () => {
    expect(filesMatching(routeFiles, GOTO)).toEqual([...PAGES_THAT_MOVE].sort());
  });

  it('are found to redirect and to move however the call is written', () => {
    expect('if (x) redirect (307, a);').toMatch(REDIRECT);
    expect('throw redirect(307, a)').toMatch(REDIRECT);
    expect('void goto(url)').toMatch(GOTO);
    expect('flow.goto(url); preredirect(1)').not.toMatch(GOTO);
    expect('flow.redirect(1)').not.toMatch(REDIRECT);
  });
});

describe('the view controllers', () => {
  /** The kernel's types and helpers and each app's facts, views and controller: what decides, apart from what reads and draws. */
  const pure = [
    ...sources('lib/flow').filter(({ file }) => /\/(?:flow\.type|resolution)\.ts$/.test(file)),
    ...['lib/voterFlow', 'lib/contestantFlow']
      .flatMap(sources)
      .filter(({ file }) => /\/(?:facts|views|controller)\.ts$/.test(file))
  ];

  it('are pure: they import no Svelte, no SvelteKit, no context and no data reader', () => {
    expect(pure.length).toBeGreaterThan(0);
    expect(
      filesMatching(pure, /from\s+'(?:svelte|@sveltejs\/kit|\$app\/|#lib\/(?:api|contexts|paraglide|server)\/)[^']*'/)
    ).toEqual([]);
  });

  it('do not import each other: what they share is in the kernel', () => {
    expect(filesMatching(sources('lib/voterFlow'), /contestantFlow/)).toEqual([]);
    expect(filesMatching(sources('lib/contestantFlow'), /voterFlow/)).toEqual([]);
    expect(filesMatching(sources('lib/flow'), /voterFlow|contestantFlow/)).toEqual([]);
  });
});
