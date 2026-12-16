/**
 * Unit tests for the split of `contestant-identity-provider.spec.ts` over two projects.
 *
 * `contestant-identity-provider-matrix` runs the describes that write the project's one settings row, and `contestant-identity-provider` runs every other describe side by side. The config selects the matrix describes by their tag, so a describe that writes the settings row without the tag would run beside the others and race them, and a tag on any other describe would serialise it for nothing. The spec and the config are read as text: each top-level describe of the spec is held to "tagged exactly when it writes the settings row", and the config's tag expression is held to both projects' selection and to the spec's tag.
 *
 * Run: yarn test:unit:tests identityProviderMatrixTag
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const TESTS_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const SPEC = path.join(TESTS_DIR, 'tests/specs/contestant/contestant-identity-provider.spec.ts');
const CONFIG = path.join(TESTS_DIR, 'playwright.config.ts');

const TAG = '@identity-provider-matrix';
const TAG_OPTION = `{ tag: '${TAG}' }`;
const SETTINGS_ROW_WRITER = 'setIdentityProviderMatrix(';

interface TopLevelDescribe {
  title: string;
  opener: string;
  body: string;
}

/** Splits the spec into its top-level describes: each runs from a `test.describe(` line at column 0 to the next `});` at column 0. */
function topLevelDescribes(source: string): Array<TopLevelDescribe> {
  const describes: Array<TopLevelDescribe> = [];
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const opener = lines[i];
    if (!opener.startsWith('test.describe(')) continue;
    const end = lines.findIndex((line, j) => j > i && line === '});');
    expect(end, `the describe at line ${i + 1} has no closing line`).toBeGreaterThan(i);
    const title = opener.match(/^test\.describe\('([^']+)'/)?.[1];
    expect(title, `the describe at line ${i + 1} has no single-quoted title`).toBeDefined();
    describes.push({ title: title!, opener, body: lines.slice(i + 1, end).join('\n') });
    i = end;
  }
  return describes;
}

/** Reads the config's tag expression from its declaration. */
function configTagExpression(source: string): RegExp {
  const match = source.match(/^const IDENTITY_PROVIDER_MATRIX_TAG = \/(.+)\/;$/m);
  expect(match, 'playwright.config.ts declares no IDENTITY_PROVIDER_MATRIX_TAG').not.toBeNull();
  return new RegExp(match![1]);
}

describe('the identity-provider matrix tag', () => {
  const spec = fs.readFileSync(SPEC, 'utf8');
  const config = fs.readFileSync(CONFIG, 'utf8');
  const describes = topLevelDescribes(spec);

  it('is carried by exactly the two top-level describes that write the settings row', () => {
    const tagged = describes.filter((d) => d.opener.includes(TAG_OPTION)).map((d) => d.title);
    const writers = describes.filter((d) => d.body.includes(SETTINGS_ROW_WRITER)).map((d) => d.title);
    expect(tagged).toHaveLength(2);
    expect(tagged).toEqual(writers);
  });

  it('appears nowhere else in the spec', () => {
    expect(spec.split(TAG).length - 1).toBe(2);
  });

  it('selects the matrix project and is excluded from the other project', () => {
    const block = (name: string): string => {
      const start = config.indexOf(`name: '${name}',`);
      expect(start, `playwright.config.ts has no project ${name}`).toBeGreaterThan(-1);
      return config.slice(start, config.indexOf('\n  }', start));
    };
    expect(block('contestant-identity-provider-matrix')).toContain('grep: IDENTITY_PROVIDER_MATRIX_TAG,');
    expect(block('contestant-identity-provider-matrix')).not.toContain('grepInvert');
    expect(block('contestant-identity-provider')).toContain('grepInvert: IDENTITY_PROVIDER_MATRIX_TAG,');
    expect(block('contestant-identity-provider')).not.toMatch(/\bgrep:/);
  });

  it('matches the tag as Playwright appends it to a test title, and no describe title of the spec', () => {
    const expression = configTagExpression(config);
    for (const d of describes) {
      expect(expression.test(`contestant-identity-provider.spec.ts ${d.title} a test`), d.title).toBe(false);
      expect(expression.test(`contestant-identity-provider.spec.ts ${d.title} ${TAG} a test`), d.title).toBe(true);
    }
    expect(expression.test(`a title ${TAG}-other`)).toBe(false);
  });
});
