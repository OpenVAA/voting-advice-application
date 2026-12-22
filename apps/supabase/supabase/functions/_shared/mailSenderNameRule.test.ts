/**
 * The rule for a mail sender's display name, held equal in its three copies.
 *
 * The name goes into a From header, so each tier checks it: `isMailSenderName` of `@openvaa/app-shared` where it is stored, `public.account_access_mail_settings` where it is read, and `parseMailSettings` in the Edge Functions, which cannot import the package, before it is sent. The three must accept and refuse the same names.
 *
 * The SQL copy's length bounds and patterns are read from the declarative schema and applied here as JavaScript patterns; every escape they use means the same in both. `95-per-project-settings.test.sql` runs the same rule in Postgres. U+0000 and lone surrogates are left out, because a `jsonb` string holds neither.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseMailSettings } from './mailTemplates.ts';
import { isMailSenderName } from '../../../../../packages/app-shared/src/settings/mailSettings.ts';

type Rule = (name: string) => boolean;

const SCHEMA = readFileSync(new URL('../../schema/502-email-helpers.sql', import.meta.url), 'utf8');

/**
 * The rule as `public.account_access_mail_settings` writes it.
 * @param sql - The text of the schema file.
 * @returns The rule; throws when the text does not hold one length check and two refused patterns.
 */
function sqlRule(sql: string): Rule {
  const bounds = [...sql.matchAll(/char_length\(n\.sender_name\) BETWEEN (\d+) AND (\d+)/g)];
  const refused = [...sql.matchAll(/n\.sender_name !~ '([^']+)'/g)].map((match) => new RegExp(match[1], 'u'));
  const conditions = sql.match(/\bn\.sender_name\b/g)?.length;
  // One read of the name in the select list, one length check and two patterns: a further condition would go unread here.
  if (bounds.length !== 1 || refused.length !== 2 || conditions !== 4)
    throw new Error('502-email-helpers.sql does not hold the sender-name rule in the form this test reads');
  const [min, max] = [Number(bounds[0][1]), Number(bounds[0][2])];
  return (name) => {
    const length = [...name].length;
    return length >= min && length <= max && !refused.some((pattern) => pattern.test(name));
  };
}

/** Every name compared: each character of the Basic Multilingual Plane alone and inside a name, some beyond it, and names around the length bounds. */
function candidateNames(): Array<string> {
  const names = [''];
  for (let code = 1; code <= 0xffff; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const character = String.fromCodePoint(code);
    names.push(character, `a${character}b`);
  }
  for (const character of ['a', 'ä', '😀', '\u{10ffff}', ' ', '\u3000'])
    for (const length of [1, 2, 63, 64, 65, 128]) names.push(character.repeat(length));
  names.push(' a', 'a ', ' \u00a0\u3000', 'a\r\nBcc: x@example.org');
  return names;
}

const NAMES = candidateNames();

const STORED: Rule = isMailSenderName;

/** The rule as the Edge Functions apply it. */
function sent(name: string): boolean {
  return parseMailSettings({ senderName: name }).senderName === name;
}

/** The names two rules disagree on, as JSON strings so that an invisible character can be read. */
function disagreements(one: Rule, other: Rule): Array<string> {
  return NAMES.filter((name) => one(name) !== other(name)).map((name) => JSON.stringify(name));
}

describe('the sender-name rule', () => {
  it('is the same where the name is stored and where it is read', () => {
    expect(disagreements(STORED, sqlRule(SCHEMA))).toEqual([]);
  });

  it('is the same where the name is stored and where it is sent', () => {
    expect(disagreements(STORED, sent)).toEqual([]);
    // Each name goes through the whole parse of the mail settings, which takes seconds on a loaded machine.
  }, 60_000);

  it('is compared on names it accepts and names it refuses', () => {
    expect(NAMES.filter(STORED).length).toBeGreaterThan(0);
    expect(NAMES.filter((name) => !STORED(name)).length).toBeGreaterThan(0);
  });

  it.each([
    ['a length bound', 'BETWEEN 1 AND 64', 'BETWEEN 1 AND 65'],
    ['the C1 control characters', '\\x7f-\\x9f', '\\x7f'],
    ['a blank character', '\\u3000', '']
  ])('is red on a copy of the SQL rule that differs in %s', (_label, from, to) => {
    const changed = SCHEMA.replaceAll(from, to);
    expect(changed).not.toBe(SCHEMA);
    expect(disagreements(STORED, sqlRule(changed))).not.toEqual([]);
  });

  it('refuses to read a schema whose rule has a further condition', () => {
    const changed = SCHEMA.replace(
      'AND char_length(n.sender_name)',
      "AND n.sender_name <> 'x' AND char_length(n.sender_name)"
    );
    expect(changed).not.toBe(SCHEMA);
    expect(() => sqlRule(changed)).toThrow('does not hold the sender-name rule');
  });
});
