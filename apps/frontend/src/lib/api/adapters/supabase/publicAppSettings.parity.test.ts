/**
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONSENT_MODES, VISIT_ID_MODES } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';

/**
 * The analytics modes are written twice, in `@openvaa/app-shared` and in `public.get_public_app_settings`, which answers a stored mode outside its own list as `"invalid"`, so these tests hold the two equal.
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
