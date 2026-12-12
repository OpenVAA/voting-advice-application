/**
 * The labels of the pending-tasks page and their parity with the kinds, outcomes and accept effects the database answers.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NOMINATION_ACTION_OUTCOMES, PENDING_TASK_KINDS } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { ACCEPT_EFFECT_KEYS, OUTCOME_KEYS, outcomeKey, QUEUE_KIND_KEYS, queueKindKey } from './labels';

const LOCALES = ['en', 'fi', 'sv', 'da', 'et', 'fr', 'lb'];

/** Every key of one locale's catalogue of this page, flattened as the message compiler reads them. */
function catalogueKeys(locale: string): Set<string> {
  const file = fileURLToPath(new URL(`../../../../messages/${locale}/adminApp.pendingTasks.json`, import.meta.url));
  const keys = new Set<string>();
  walk(JSON.parse(readFileSync(file, 'utf8')), '', keys);
  return keys;
}

/** Add the flattened keys of `value` under `prefix` to `keys`; an array is a leaf, as a plural message is. */
function walk(value: unknown, prefix: string, keys: Set<string>): void {
  if (value && typeof value === 'object' && !Array.isArray(value))
    for (const [key, child] of Object.entries(value)) walk(child, prefix ? `${prefix}.${key}` : key, keys);
  else keys.add(prefix);
}

describe('the label maps', () => {
  it('label every queue kind and no other', () => {
    expect(Object.keys(QUEUE_KIND_KEYS).sort()).toEqual([...PENDING_TASK_KINDS].sort());
  });

  it('label every action outcome and no other', () => {
    expect(Object.keys(OUTCOME_KEYS).sort()).toEqual([...NOMINATION_ACTION_OUTCOMES].sort());
  });

  it('label every accept effect and no other', () => {
    expect(Object.keys(ACCEPT_EFFECT_KEYS).sort()).toEqual(['ambiguous', 'create', 'link']);
  });

  it.each(LOCALES)('name only keys the %s catalogue holds', (locale) => {
    const keys = catalogueKeys(locale);
    for (const key of [
      ...Object.values(QUEUE_KIND_KEYS),
      ...Object.values(OUTCOME_KEYS),
      ...Object.values(ACCEPT_EFFECT_KEYS)
    ])
      expect(keys).toContain(key);
  });

  it.each(LOCALES.slice(1))('the %s catalogue holds exactly the English keys', (locale) => {
    expect([...catalogueKeys(locale)].sort()).toEqual([...catalogueKeys('en')].sort());
  });
});

describe('outcomeKey and queueKindKey', () => {
  it('answer the failure for an unknown or inherited outcome', () => {
    expect(outcomeKey('done')).toBe(OUTCOME_KEYS.done);
    expect(outcomeKey('toString')).toBe(OUTCOME_KEYS.failed);
    expect(outcomeKey(undefined)).toBe(OUTCOME_KEYS.failed);
  });

  it('answer undefined for an unknown kind', () => {
    expect(queueKindKey('name-change')).toBe(QUEUE_KIND_KEYS['name-change']);
    expect(queueKindKey('__proto__')).toBeUndefined();
  });
});
