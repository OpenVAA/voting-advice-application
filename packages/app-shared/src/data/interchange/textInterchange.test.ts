/**
 * The text format: a document of texts survives the translator's table, one column per language, and an empty key is refused.
 */

import { describe, expect, it } from 'vitest';
import { parseInterchange } from './core/parse';
import { flattenTable, unflattenTable } from './core/table';
import { TEXT_FORMAT } from './textInterchange.schema';

const document = {
  format: 'openvaa-texts',
  version: 1,
  texts: [
    { external_id: 'common.next', text: { en: 'Next', fi: 'Seuraava' } },
    { external_id: 'results.count', text: { en: '{count, plural, other {#}}', fi: '{count}' } }
  ]
};

describe('TEXT_FORMAT', () => {
  it('reads its own table back, with a column for each language', () => {
    const parsed = parseInterchange(TEXT_FORMAT, document);
    expect(parsed).toEqual({ success: true, data: document });
    if (!parsed.success) return;
    const table = flattenTable(TEXT_FORMAT, parsed.data, { locales: ['en', 'fi'] });
    expect(table[0]).toEqual(['format_version', 'kind', 'external_id', 'text.en', 'text.fi']);
    expect(unflattenTable(TEXT_FORMAT, table, { locales: ['en', 'fi'] })).toMatchObject({
      success: true,
      data: document
    });
  });

  it('refuses a text without a key', () => {
    expect(parseInterchange(TEXT_FORMAT, { ...document, texts: [{ text: { en: 'x' } }] }).success).toBe(false);
  });
});
