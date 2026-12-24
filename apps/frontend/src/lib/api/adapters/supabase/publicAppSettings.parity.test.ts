/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONSENT_MODES, StoredSettingsSchema, VISIT_ID_MODES } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { PUBLIC_CUSTOMIZATION_KEYS } from './utils/publicCustomizationKeys';

/**
 * The SQL that repeats lists written in TypeScript, which these tests hold equal:
 *
 * - The analytics modes of `@openvaa/app-shared`: `public.get_public_app_settings` answers a stored mode outside its own list as `"invalid"`.
 * - The members of `contestantApp` in `StoredSettingsSchema`: `private.contestant_app_served_entity_types_valid` refuses a `contestantApp` that holds any other member, which allows no registration mode.
 * - The {@link PUBLIC_CUSTOMIZATION_KEYS}: `public.get_public_app_settings` answers only the branding members in its own list.
 */
const SQL = readFileSync(
  fileURLToPath(new URL('../../../../../../supabase/supabase/schema/106-app-settings.sql', import.meta.url)),
  'utf8'
);

/**
 * The words `get_public_app_settings` accepts for a mode: the JSON strings on the line that builds the answer's member, `invalid` left out.
 * @param member - The member's name in the answer.
 * @returns The words in their order.
 * @throws When no line, or more than one, builds the member.
 */
function acceptedWords(member: string): Array<string> {
  const lines = SQL.split('\n').filter((line) => line.trimStart().startsWith(`'${member}',`));
  if (lines.length !== 1) throw new Error(`Expected one line starting with "'${member}',", found ${lines.length}`);
  return [...lines[0].matchAll(/"([^"]*)"/g)].map((match) => match[1]).filter((word) => word !== 'invalid');
}

/**
 * The first group of every match of `name` in the part of the SQL that `source` matches.
 * @param sql - The SQL to read.
 * @param source - Matches the part that holds the list, as its first group.
 * @param name - A global pattern matching one name of the list, as its first group.
 * @returns The names, sorted.
 * @throws When the list is not found or holds no name.
 */
function listedNames(sql: string, source: RegExp, name: RegExp): Array<string> {
  const names = [...(sql.match(source)?.[1] ?? '').matchAll(name)].map((match) => match[1]);
  if (names.length === 0) throw new Error(`Expected names in the SQL matching ${source}, found none`);
  return names.sort();
}

/** The members `contestant_app_served_entity_types_valid` subtracts from the stored `contestantApp`. */
function acceptedContestantAppMembers(sql = SQL): Array<string> {
  return listedNames(sql, /c\.root((?: - '[^']+')+)/, /- '([^']+)'/g);
}

/** The first string of each row of the `VALUES` list `get_public_app_settings` builds its `customization` answer from. */
function answeredCustomizationMembers(sql = SQL): Array<string> {
  return listedNames(sql, /VALUES((?:(?!VALUES)[\s\S])*?)\) AS k \(key, shape, nullable\)/, /\(\s*'([^']+)'/g);
}

describe('the analytics modes of app-shared equal the database', () => {
  it('names the consent modes the database accepts, in its order', () => {
    expect([...CONSENT_MODES]).toEqual(acceptedWords('consentMode'));
  });

  it('names the visit-id modes the database accepts, in its order', () => {
    expect([...VISIT_ID_MODES]).toEqual(acceptedWords('visitIdMode'));
  });

  it('fails by name when a line is missing', () => {
    expect(() => acceptedWords('noSuchMode')).toThrow('noSuchMode');
  });
});

describe('the setting member lists of the code equal the database', () => {
  it('names the contestantApp members the database accepts', () => {
    const { contestantApp } = StoredSettingsSchema.shape;
    expect(Object.keys(contestantApp.unwrap().shape).sort()).toEqual(acceptedContestantAppMembers());
  });

  it('names the customization members the database answers', () => {
    expect([...PUBLIC_CUSTOMIZATION_KEYS].sort()).toEqual(answeredCustomizationMembers());
  });

  it('fails when a list is missing', () => {
    expect(() => acceptedContestantAppMembers('')).toThrow('found none');
    expect(() => answeredCustomizationMembers('')).toThrow('found none');
  });
});
