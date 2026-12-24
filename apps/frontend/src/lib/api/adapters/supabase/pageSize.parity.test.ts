/**
 * The page size the Supabase readers request must equal PostgREST `max_rows` of the local stack and of a hosted project, or a paged read is cut short by the server.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SUPABASE_PAGE_SIZE } from './pageSize.ts';

const REPOSITORY_ROOT = fileURLToPath(new URL('../../../../../../../', import.meta.url));

/** The local stack's configuration, relative to the repository root. */
const CONFIG_TOML_PATH = 'apps/supabase/supabase/config.toml';

/** The hosted project's settings Terraform writes, relative to the repository root. */
const HOSTED_SETTINGS_PATH = 'infra/modules/supabase/hosted-settings.json';

/**
 * `[api] max_rows` of a `config.toml` text, by a line read: a table runs from its `[name]` header to the next header, and a key of the same name in another table does not count.
 *
 * @throws when `[api]` holds no `max_rows`, holds it twice, or holds it in a form other than an integer.
 */
function readLocalMaxRows(text: string): number {
  let table: string | undefined;
  const values: Array<string> = [];
  for (const line of text.split('\n')) {
    const header = /^\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?$/.exec(line);
    if (header) table = header[1];
    else if (table === 'api') {
      const assignment = /^\s*max_rows\s*=\s*(.*?)\s*(?:#.*)?$/.exec(line);
      if (assignment) values.push(assignment[1]);
    }
  }
  if (values.length !== 1)
    throw new Error(`${CONFIG_TOML_PATH}: [api] holds max_rows ${values.length} times, so its value cannot be read`);
  if (!/^\d+$/.test(values[0])) throw new Error(`${CONFIG_TOML_PATH}: [api] max_rows '${values[0]}' is not an integer`);
  return Number(values[0]);
}

/**
 * `api.max_rows` of a `hosted-settings.json` text.
 *
 * @throws when the value is not an integer.
 */
function readHostedMaxRows(text: string): number {
  const value = (JSON.parse(text) as { api?: { max_rows?: unknown } }).api?.max_rows;
  if (!Number.isInteger(value)) throw new Error(`${HOSTED_SETTINGS_PATH}: api.max_rows is not an integer`);
  return value as number;
}

/**
 * The disagreement between the page size and the two `max_rows` values.
 *
 * @returns No message when the three are equal, else one message naming all three.
 */
function pageSizeParity({
  pageSize,
  localMaxRows,
  hostedMaxRows
}: {
  pageSize: number;
  localMaxRows: number;
  hostedMaxRows: number;
}): Array<string> {
  if (pageSize === localMaxRows && pageSize === hostedMaxRows) return [];
  return [
    `SUPABASE_PAGE_SIZE is ${pageSize}, ${CONFIG_TOML_PATH} [api] max_rows is ${localMaxRows} and ${HOSTED_SETTINGS_PATH} api.max_rows is ${hostedMaxRows}; the three must be equal`
  ];
}

describe('the Supabase page size', () => {
  it('equals max_rows of the local stack and of a hosted project', () => {
    const localMaxRows = readLocalMaxRows(readFileSync(`${REPOSITORY_ROOT}${CONFIG_TOML_PATH}`, 'utf8'));
    const hostedMaxRows = readHostedMaxRows(readFileSync(`${REPOSITORY_ROOT}${HOSTED_SETTINGS_PATH}`, 'utf8'));
    expect(pageSizeParity({ pageSize: SUPABASE_PAGE_SIZE, localMaxRows, hostedMaxRows })).toEqual([]);
  });

  it.each([
    [50000, 50000, 1000],
    [50000, 1000, 50000],
    [1000, 50000, 50000]
  ])(
    'reports page size %i, local %i, hosted %i as one disagreement naming all three',
    (pageSize, localMaxRows, hostedMaxRows) => {
      const messages = pageSizeParity({ pageSize, localMaxRows, hostedMaxRows });
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain(`SUPABASE_PAGE_SIZE is ${pageSize}`);
      expect(messages[0]).toContain(`max_rows is ${localMaxRows}`);
      expect(messages[0]).toContain(`api.max_rows is ${hostedMaxRows}`);
    }
  );

  it('reads max_rows from the [api] table only', () => {
    expect(readLocalMaxRows('[db]\nmax_rows = 7\n[api]\nmax_rows = 50000\n')).toBe(50000);
    expect(() => readLocalMaxRows('[db]\nmax_rows = 7\n[api]\nenabled = true\n')).toThrow(CONFIG_TOML_PATH);
  });

  it('refuses a config whose [api] max_rows is written twice, naming the file', () => {
    expect(() => readLocalMaxRows('[api]\nmax_rows = 50000\nmax_rows = 1000\n')).toThrow(CONFIG_TOML_PATH);
  });
});
