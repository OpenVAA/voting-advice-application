/**
 * Source-level guard: no Supabase key reaches the command line of a `curl` or `sed` process in the three scripts that handle the local stack's keys.
 *
 * A process's arguments are readable through `ps` by every local user for as long as it runs, so these scripts hand a key to `curl` through `--config` on a process substitution fed by the `printf` builtin, and to the `.env` rewrite through `node`'s environment. This test reads each script's text, drops its whole-line comments, and fails when a key variable, or any variable whose name ends in `_KEY`, appears among the arguments of a `curl` or `sed` command. The text inside a process substitution `<(...)` is not an argument of the command around it: it is a separate command, and `printf` there is a builtin that starts no process.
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

/** An assignment `NAME=` at the start of a command, and the rest of its logical line. */
const ASSIGNMENT = /(?:^|[\s;&|(])([A-Za-z_][A-Za-z0-9_]*)=(?=([^\n]*))/gm;

/** A value that reads the keys: the `supabase status` output, or a `_KEY` variable or line such as `SUPABASE_SECRET_KEY` or `SECRET_KEY=`. */
const KEY_SOURCE = /supabase status|[A-Z0-9]_KEY(?![A-Za-z0-9_])/;

/** A reference to any of the shell variables `names`, plain or braced. */
function referencePattern(names: Iterable<string>): RegExp {
  const alternatives = [...names].join('|');
  return new RegExp(`\\$(?:\\{(?:${alternatives})(?:[:#%/^,][^}]*)?\\}|(?:${alternatives})(?![A-Za-z0-9_]))`);
}

/**
 * The shell variables of a script's code that hold a key: every variable assigned a value that reads the keys, or that names a variable already found, collected until the set stops growing.
 */
function keyVariablesOf(code: string): Set<string> {
  const assignments = [...code.replace(/\\\n/g, ' ').matchAll(ASSIGNMENT)].map(([, name, value]) => ({ name, value }));
  const found = new Set<string>();
  let size = -1;
  while (found.size !== size) {
    size = found.size;
    const reference = found.size > 0 ? referencePattern(found) : undefined;
    for (const { name, value } of assignments) {
      if (KEY_SOURCE.test(value) || reference?.test(value)) found.add(name);
    }
  }
  return found;
}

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

/** A reference to any variable whose name ends in `_KEY`, such as `SUPABASE_SECRET_KEY` inherited from the environment. */
const ANY_KEY_REFERENCE = /\$\{?[A-Z0-9_]*_KEY(?![A-Za-z0-9_])/;

/** Each `curl` or `sed` command of a script's text whose arguments name a key variable, as `<command>: <first line of its arguments>`. */
function keysOnArgv(text: string): Array<string> {
  const code = stripComments(text);
  const keyVariables = keyVariablesOf(code);
  const keyReference = keyVariables.size > 0 ? referencePattern(keyVariables) : undefined;
  const found: Array<string> = [];
  for (const match of code.matchAll(COMMAND_WORD)) {
    const start = (match.index ?? 0) + match[1].length;
    const args = argumentText(code, start);
    if (keyReference?.test(args) || ANY_KEY_REFERENCE.test(args))
      found.push(`${match[2]}: ${args.split('\n')[0].trim()}`);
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
      'SECRET_KEY="$(read_env_var SUPABASE_SECRET_KEY)"\nbuckets="$(curl -s -H "apikey: $SECRET_KEY" -H "Authorization: Bearer $SECRET_KEY" \\\n  "$SUPABASE_URL/storage/v1/bucket" || true)"\n'
    ],
    [
      'sed -i -e with both keys',
      'S=$(supabase status -o env)\nPUBLISHABLE_KEY="$(printf \'%s\\n\' "$S" | grep \'^PUBLISHABLE_KEY=\' | cut -d= -f2-)"\nSECRET_KEY="$(printf \'%s\\n\' "$S" | grep \'^SECRET_KEY=\' | cut -d= -f2-)"\nsed -i \\\n  -e "s|^PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*|PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY|" \\\n  -e "s|^SUPABASE_SECRET_KEY=.*|SUPABASE_SECRET_KEY=$SECRET_KEY|" \\\n  "$ENV_FILE"\n'
    ],
    [
      'sed -e with the short names',
      'S=$(supabase status -o env)\nP=$(printf \'%s\\n\' "$S" | grep \'^PUBLISHABLE_KEY=\' | cut -d= -f2-)\nK=$(printf \'%s\\n\' "$S" | grep \'^SECRET_KEY=\' | cut -d= -f2-)\nsed -i -e "s|^PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*|PUBLIC_SUPABASE_PUBLISHABLE_KEY=$P|" \\\n  -e "s|^SUPABASE_SECRET_KEY=.*|SUPABASE_SECRET_KEY=$K|" .env\n'
    ],
    [
      'a braced variable',
      'SECRET_KEY="$(read_env_var SUPABASE_SECRET_KEY)"\ncurl -s --header "apikey: ${SECRET_KEY}" "$URL"\n'
    ],
    ['a pipeline into curl', 'SK="$SUPABASE_SECRET_KEY"\nprintf x | curl -s -H "Authorization: Bearer $SK" "$URL"\n'],
    ['a key inherited from the environment', 'curl -s -H "apikey: $SUPABASE_SECRET_KEY" "$URL"\n'],
    [
      'a key read into a name of its own',
      'S=$(supabase status -o env)\nR=$(printf \'%s\\n\' "$S" | grep \'^SECRET_KEY=\' | cut -d= -f2-)\nsed -i -e "s|x|$R|" .env\n'
    ]
  ])('the guard finds %s', (_name, sample) => {
    expect(keysOnArgv(sample)).toHaveLength(1);
  });

  it.each([
    [
      'curl --config on a process substitution',
      'SECRET_KEY="$(read_env_var SUPABASE_SECRET_KEY)"\nbuckets="$(curl -s --config <(printf \'header = "apikey: %s"\\nheader = "Authorization: Bearer %s"\\n\' "$SECRET_KEY" "$SECRET_KEY") \\\n  "$SUPABASE_URL/storage/v1/bucket" || true)"\n'
    ],
    [
      'node reading the keys from its environment',
      'SECRET_KEY="$(read_env_var SUPABASE_SECRET_KEY)"\nPUBLISHABLE_KEY="$(read_env_var PUBLIC_SUPABASE_PUBLISHABLE_KEY)"\nPK="$PUBLISHABLE_KEY" SK="$SECRET_KEY" node -e \'process.env.PK\' "$ENV_FILE"\n'
    ],
    ['a key piped into sed', "S=$(supabase status -o env)\nprintf '%s\\n' \"$S\" | sed -n 's/^SECRET_KEY=//p'\n"],
    [
      'a variable whose name only begins like a key',
      'S=$(supabase status -o env)\ncurl -s -H "x: $SUPABASE_URL" "$SUPABASE_URL/rest/v1/"\n'
    ],
    ['a key in a comment', 'SECRET_KEY="$(read_env_var SUPABASE_SECRET_KEY)"\n# curl -H "apikey: $SECRET_KEY"\n']
  ])('the guard passes %s', (_name, sample) => {
    expect(keysOnArgv(sample)).toEqual([]);
  });
});
