/**
 * Source-level guard over the read sites of `apiKeys.ts`, the one module that reads the platform's API keys.
 *
 * `apiKeys.ts` names the Deno global, so vitest does not import it; what it does with the values it reads is tested in `apiKeyResolution.test.ts`. This file pins the reads themselves against the module's source text: each exported reader hands the resolution the variables of its own kind, and `requireEnv` wraps the project's two name variables and nothing else, since wrapping a platform-injected name would make the edge-environment guard demand it in the functions' template.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { API_KEY_VARIABLES } from './apiKeyResolution.ts';
import type { ApiKeyKind } from './apiKeyResolution.ts';

const SOURCE = readFileSync(new URL('./apiKeys.ts', import.meta.url), 'utf8');

/** The source with its block comments and its whole-line comments removed. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** Each exported reader of `apiKeys.ts` with the kind of key it reads and that kind's variables. */
const READERS = (
  [
    ['publishableKey', 'publishable'],
    ['secretKey', 'secret']
  ] as const satisfies ReadonlyArray<readonly [string, ApiKeyKind]>
).map(([reader, kind]) => ({ reader, kind, ...API_KEY_VARIABLES[kind] }));

/** The text of an exported function, from its declaration to the closing brace at column 0. */
function functionBody(name: string): string {
  const start = CODE.search(new RegExp(`^export function ${name}\\(`, 'm'));
  expect(start, `function ${name} was not found`).toBeGreaterThan(-1);
  const end = CODE.indexOf('\n}', start);
  return CODE.slice(start, end + 2);
}

describe('apiKeys.ts read sites', () => {
  it('reads the platform’s two dictionaries and two legacy keys and the project’s two name variables, each by its literal name, and nothing else', () => {
    const reads = Array.from(CODE.matchAll(/Deno\.env\.get\(\s*'([A-Z_]+)'\s*\)/g)).map((match) => match[1]);

    expect(reads.length).toBe(CODE.split('Deno.env.get(').length - 1);
    expect([...new Set(reads)].sort()).toEqual(
      Object.values(API_KEY_VARIABLES)
        .flatMap(({ dictionary, legacy, entry }) => [dictionary, legacy, entry])
        .sort()
    );
  });

  it('wraps exactly the two FUNCTIONS_*_KEY_NAME reads in requireEnv', () => {
    const wrapped = Array.from(
      CODE.matchAll(/requireEnv\(\s*'([A-Z_]+)',\s*Deno\.env\.get\(\s*'([A-Z_]+)'\s*\)\s*\)/g)
    );

    expect(wrapped.map((match) => match[1]).sort()).toEqual(
      Object.values(API_KEY_VARIABLES)
        .map(({ entry }) => entry)
        .sort()
    );
    for (const [, name, read] of wrapped) expect(read).toBe(name);
    expect(CODE.split('requireEnv(').length - 1).toBe(wrapped.length);
  });

  it.each(READERS)(
    '$reader resolves the $kind key from its dictionary and its legacy variable',
    ({ reader, kind, dictionary, legacy }) => {
      const body = functionBody(reader);

      expect(body).toContain(`'${kind}'`);
      expect(body).toMatch(new RegExp(`dictionary: Deno\\.env\\.get\\('${dictionary}'\\)`));
      expect(body).toMatch(new RegExp(`legacy: Deno\\.env\\.get\\('${legacy}'\\)`));
    }
  );

  it.each(READERS)(
    '$reader hands the resolution the entry $entry names, read through requireEnv',
    ({ reader, entry }) => {
      expect(functionBody(reader)).toMatch(
        new RegExp(`entry: requireEnv\\('${entry}', Deno\\.env\\.get\\('${entry}'\\)\\)`)
      );
    }
  );

  it('serviceRoleKeys lists the configured secret key and the legacy service-role key, reading no name variable of its own', () => {
    const body = functionBody('serviceRoleKeys');

    expect(body).toMatch(/secretKey\(\)/);
    expect(body).toMatch(new RegExp(`Deno\\.env\\.get\\('${API_KEY_VARIABLES.secret.legacy}'\\)`));
    expect(body.split('Deno.env.get(').length - 1).toBe(1);
    expect(body).not.toContain('requireEnv(');
    expect(body).toContain('serviceRoleCandidates(');
  });

  it('keeps one reader for the module, so each kind of key is logged once per worker', () => {
    expect(CODE.split('apiKeyReader(').length - 1).toBe(1);
    expect(CODE).toMatch(/^const \w+ = apiKeyReader\(/m);
  });
});
