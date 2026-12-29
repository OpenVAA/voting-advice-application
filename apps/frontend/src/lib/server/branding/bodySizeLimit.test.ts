// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { ENTITY_IMAGE_MAX_BYTES } from '#lib/dynamic-components/entityProfileFields/entityImageLimit.ts';
import { BRANDING_FORM_MAX_BYTES, PARTNER_LOGO_FORM_MAX_BYTES } from './brandingUpload';

const DOCKERFILE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../../Dockerfile'), 'utf8');

/**
 * Parse a `BODY_SIZE_LIMIT` value as adapter-node does: a number with an optional `K`, `M` or `G` suffix of powers of 1024.
 */
function parseAsBytes(value: string): number {
  const multiplier = { K: 1024, M: 1024 ** 2, G: 1024 ** 3 }[value.at(-1)?.toUpperCase() ?? ''];
  return multiplier ? Number(value.slice(0, -1)) * multiplier : Number(value);
}

/** The `ENV BODY_SIZE_LIMIT=` lines of a Dockerfile, with their line indexes. */
function bodySizeLimitLines(dockerfile: string): Array<{ index: number; value: string }> {
  return dockerfile
    .split('\n')
    .map((line, index) => ({ index, match: /^ENV BODY_SIZE_LIMIT=(\S+)\s*$/.exec(line.trim()) }))
    .filter(({ match }) => match !== null)
    .map(({ index, match }) => ({ index, value: match![1] }));
}

describe('the production image BODY_SIZE_LIMIT', () => {
  test('is set once, in the production stage', () => {
    const lines = bodySizeLimitLines(DOCKERFILE);
    expect(lines).toHaveLength(1);
    const productionStage = DOCKERFILE.split('\n').findIndex((line) =>
      /^FROM base AS production\s*$/.test(line.trim())
    );
    expect(productionStage).toBeGreaterThanOrEqual(0);
    expect(lines[0].index).toBeGreaterThan(productionStage);
  });

  test('admits the largest branding form', () => {
    const [line] = bodySizeLimitLines(DOCKERFILE);
    const limit = parseAsBytes(line.value);
    expect(Number.isNaN(limit)).toBe(false);
    expect(limit).toBeGreaterThanOrEqual(BRANDING_FORM_MAX_BYTES);
  });

  test('is above the largest image of an entity, which a save sends with other data', () => {
    const [line] = bodySizeLimitLines(DOCKERFILE);
    expect(parseAsBytes(line.value)).toBeGreaterThan(ENTITY_IMAGE_MAX_BYTES);
  });

  test('the largest partner logo form fits the largest branding form', () => {
    expect(PARTNER_LOGO_FORM_MAX_BYTES).toBeLessThanOrEqual(BRANDING_FORM_MAX_BYTES);
  });

  test('the parse follows adapter-node', () => {
    expect(parseAsBytes('512K')).toBe(512 * 1024);
    expect(parseAsBytes('11M')).toBe(11 * 1024 ** 2);
    expect(parseAsBytes('1G')).toBe(1024 ** 3);
    expect(parseAsBytes('1000')).toBe(1000);
    expect(parseAsBytes('Infinity')).toBe(Infinity);
  });
});
