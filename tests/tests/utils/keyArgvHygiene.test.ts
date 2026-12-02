/**
 * Source-level guard: no Supabase key reaches the command line of a `curl` or `sed` process in the three scripts that handle the local stack's keys.
 *
 * A process's arguments are readable through `ps` by every local user for as long as it runs, so these scripts hand a key to `curl` through `--config` on a process substitution fed by the `printf` builtin, and to the `.env` rewrite through `node`'s environment. This test reads each script's text, drops its whole-line comments, and fails when a key variable appears among the arguments of a `curl` or `sed` command. The text inside a process substitution `<(...)` is not an argument of the command around it: it is a separate command, and `printf` there is a builtin that starts no process.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = new URL('../../../', import.meta.url);

/** The scripts that read or write the local stack's publishable and secret keys. */
const SCRIPTS = [
  'tests/scripts/e2e-run.sh',
  'tests/scripts/ci-write-local-keys.sh',
  '.claude/cloud-environment/setup.sh'
];

/** The shell variables that hold a key, or the `supabase status` output that holds both, in those scripts. */
const KEY_VARIABLES = ['SECRET_KEY', 'PUBLISHABLE_KEY', 'PK', 'SK', 'P', 'K', 'S'];

const KEY_REFERENCE = new RegExp(
  `\\$(?:\\{(?:${KEY_VARIABLES.join('|')})(?:[:#%/^,][^}]*)?\\}|(?:${KEY_VARIABLES.join('|')})(?![A-Za-z0-9_]))`
);

/** The commands whose arguments must never carry a key. */
const COMMAND_WORD = /(^|[\s;|&(`])(curl|sed)(?=[\s\\])/gm;

/** A script's text with its whole-line comments removed. */
function stripComments(text: string): string {
  return text.replace(/^[ \t]*#.*$/gm, '');
}

/**
 * The argument text of the command starting at `start`: everything up to the unquoted `|`, `;`, `&`, newline or unmatched `)` that ends it, with line continuations kept and the contents of every process substitution `<(...)` or `>(...)` left out.
 */
function argumentText(code: string, start: number): string {
  const stack: Array<'single' | 'double' | 'paren' | 'process'> = [];
  let text = '';
  for (let i = start; i < code.length; i++) {
    const c = code[i];
    const next = code[i + 1];
    const top = stack.at(-1);
    const inProcess = stack.includes('process');
    const keep = (s: string): void => {
      if (!inProcess) text += s;
    };
    if (top === 'single') {
      if (c === "'") stack.pop();
      keep(c);
      continue;
    }
    if (c === '\\') {
      keep(c + (next ?? ''));
      i++;
      continue;
    }
    if (top === 'double') {
      if (c === '"') stack.pop();
      else if (c === '$' && next === '(') {
        stack.push('paren');
        keep(c + next);
        i++;
        continue;
      }
      keep(c);
      continue;
    }
    if (c === "'") stack.push('single');
    else if (c === '"') stack.push('double');
    else if ((c === '<' || c === '>') && next === '(') {
      stack.push('process');
      i++;
      continue;
    } else if (c === '$' && next === '(') {
      stack.push('paren');
      keep(c + next);
      i++;
      continue;
    } else if (c === '(') stack.push('paren');
    else if (c === ')') {
      if (top === undefined) break;
      const closed = stack.pop();
      if (closed === 'process') continue;
    } else if (top === undefined && (c === '|' || c === ';' || c === '&' || c === '\n')) break;
    keep(c);
  }
  return text;
}

/** Each `curl` or `sed` command of a script's text whose arguments name a key variable, as `<command>: <first line of its arguments>`. */
function keysOnArgv(text: string): Array<string> {
  const code = stripComments(text);
  const found: Array<string> = [];
  for (const match of code.matchAll(COMMAND_WORD)) {
    const start = (match.index ?? 0) + match[1].length;
    const args = argumentText(code, start);
    if (KEY_REFERENCE.test(args)) found.push(`${match[2]}: ${args.split('\n')[0].trim()}`);
  }
  return found;
}

describe('no key on a curl or sed command line', () => {
  it.each(SCRIPTS)('%s passes no key variable to curl or sed', (script) => {
    const text = readFileSync(new URL(script, REPO_ROOT), 'utf8');

    expect(text.length).toBeGreaterThan(0);
    expect(keysOnArgv(text)).toEqual([]);
  });

  it.each([
    [
      'curl -H with the secret key',
      'buckets="$(curl -s -H "apikey: $SECRET_KEY" -H "Authorization: Bearer $SECRET_KEY" \\\n  "$SUPABASE_URL/storage/v1/bucket" || true)"\n'
    ],
    [
      'sed -i -e with both keys',
      'sed -i \\\n  -e "s|^PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*|PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY|" \\\n  -e "s|^SUPABASE_SECRET_KEY=.*|SUPABASE_SECRET_KEY=$SECRET_KEY|" \\\n  "$ENV_FILE"\n'
    ],
    [
      'sed -e with the short names',
      'sed -i -e "s|^PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*|PUBLIC_SUPABASE_PUBLISHABLE_KEY=$P|" \\\n  -e "s|^SUPABASE_SECRET_KEY=.*|SUPABASE_SECRET_KEY=$K|" .env\n'
    ],
    ['a braced variable', 'curl -s --header "apikey: ${SECRET_KEY}" "$URL"\n'],
    ['a pipeline into curl', 'printf x | curl -s -H "Authorization: Bearer $SK" "$URL"\n']
  ])('the guard finds %s', (_name, sample) => {
    expect(keysOnArgv(sample)).toHaveLength(1);
  });

  it.each([
    [
      'curl --config on a process substitution',
      'buckets="$(curl -s --config <(printf \'header = "apikey: %s"\\nheader = "Authorization: Bearer %s"\\n\' "$SECRET_KEY" "$SECRET_KEY") \\\n  "$SUPABASE_URL/storage/v1/bucket" || true)"\n'
    ],
    [
      'node reading the keys from its environment',
      'PK="$PUBLISHABLE_KEY" SK="$SECRET_KEY" node -e \'process.env.PK\' "$ENV_FILE"\n'
    ],
    ['a key piped into sed', "printf '%s\\n' \"$S\" | sed -n 's/^SECRET_KEY=//p'\n"],
    ['a variable whose name only begins like a key', 'curl -s -H "x: $SUPABASE_URL" "$SUPABASE_URL/rest/v1/"\n'],
    ['a key in a comment', '# curl -H "apikey: $SECRET_KEY"\n']
  ])('the guard passes %s', (_name, sample) => {
    expect(keysOnArgv(sample)).toEqual([]);
  });
});
