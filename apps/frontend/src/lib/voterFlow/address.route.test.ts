/**
 * The addresses the route builder writes for a place within the results, through the real builder.
 */

import { describe, expect, it, vi } from 'vitest';
import { buildRoute } from '#lib/routes/index.ts';
import { routeOfIntent } from './address';
import type { BuildRouteCurrent } from '#lib/routes/index.ts';
import type { Intent } from './views';

const locale = vi.hoisted(() => ({ current: 'en' }));

// The shared `$app/paths` stub only substitutes required `[name]` params. The results route is all optional, matcher-gated params under route groups, so this mirrors SvelteKit's own resolution: groups drop out, and an optional param without a value drops its segment.
vi.mock('$app/paths', () => ({
  resolve: (id: string, params: Record<string, string | undefined>) =>
    '/' +
    id
      .slice(1)
      .split('/')
      .filter((segment) => segment !== '' && !/^\([^)]+\)$/.test(segment))
      .map((segment) =>
        segment.replace(/\[(\[)?(\w+?)(?:=\w+)?\]\]?/g, (_, _optional, name: string) => params[name] ?? '')
      )
      .filter(Boolean)
      .join('/')
}));

// The current locale is the stub's; the project's routing is the default one, which serves `en` bare and prefixes every other locale.
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLocale: () => locale.current
}));

function current(path: string, params: Record<string, string> = {}): BuildRouteCurrent {
  return {
    params,
    route: { id: '/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]' },
    url: new URL(`http://localhost${path}`)
  };
}

function hrefOf(place: Omit<Intent, 'view'>, from: BuildRouteCurrent): string {
  return buildRoute(routeOfIntent({ view: 'results', ...place }), from);
}

describe('the address of a place within the results', () => {
  it('names the election and the list', () => {
    expect(hrefOf({ electionId: 'el-1', tab: 'organization' }, current('/results'))).toBe(
      '/results/el-1/organizations'
    );
  });

  it('never names a list the place does not', () => {
    expect(
      hrefOf(
        { electionId: 'el-1' },
        current('/results/el-1/candidates', { electionTab: 'el-1', entityTab: 'candidates' })
      )
    ).toBe('/results/el-1');
  });

  it('is the bare address without an election', () => {
    expect(hrefOf({}, current('/results/el-1', { electionTab: 'el-1' }))).toBe('/results');
  });

  it('drops the open details of the current address', () => {
    const from = current('/results/el-1/candidates/candidate/c-1', {
      electionTab: 'el-1',
      entityTab: 'candidates',
      entity: 'candidate',
      id: 'c-1'
    });
    expect(hrefOf({ electionId: 'el-1', tab: 'candidate' }, from)).toBe('/results/el-1/candidates');
  });

  it('names the open details', () => {
    expect(
      hrefOf(
        { electionId: 'el-1', tab: 'candidate', entity: { type: 'candidate', id: 'c-1' } },
        current('/results/el-1')
      )
    ).toBe('/results/el-1/candidates/candidate/c-1');
  });

  it('carries no search param of the current address', () => {
    const from = current('/results?electionId=el-1&constituencyId=co-1&other=x');
    expect(hrefOf({ electionId: 'el-1', tab: 'candidate' }, from)).toBe('/results/el-1/candidates');
  });

  it('carries the locale prefix of a locale other than the default', () => {
    locale.current = 'fi';
    try {
      expect(hrefOf({ electionId: 'el-1', tab: 'alliance' }, current('/fi/results'))).toBe(
        '/fi/results/el-1/alliances'
      );
    } finally {
      locale.current = 'en';
    }
  });
});
