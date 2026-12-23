import path from 'node:path';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * The component library guard of `eslint.config.mjs`: only the Admin App's kit imports `bits-ui`, and not its dialogs there.
 *
 * Every probe path is virtual and lies under `src`, so the real configuration applies to it. The library's rule is told from the other import bans by its id.
 */
const eslint = new ESLint();
const SRC = path.resolve(__dirname, '../..');
const RULE = '@typescript-eslint/no-restricted-imports';

/** The messages of the guard for `code` at `file`. */
async function messagesOf(file: string, code: string): Promise<Array<string>> {
  const text = file.endsWith('.svelte') ? `<script lang="ts">\n${code}</script>\n` : code;
  const [result] = await eslint.lintText(text, { filePath: path.join(SRC, file) });
  expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
  return result.messages.filter(({ ruleId }) => ruleId === RULE).map(({ message }) => message);
}

const POPOVER = "import { Popover } from 'bits-ui';\n\nexport const x = Popover;\n";

describe('the component library guard', () => {
  // The first call loads the configuration and the parser, which takes longer than a test's own time limit on a busy machine.
  beforeAll(() => messagesOf('lib/admin/__probe__.ts', POPOVER), 120_000);

  it.each([
    ['lib/admin/questions/__probe__.ts'],
    ['lib/admin/questions/__probe__.svelte'],
    ['lib/components/__probe__.svelte'],
    ['routes/admin/__probe__.svelte'],
    ['routes/(voters)/__probe__.ts']
  ])('refuses the library in %s', async (file) => {
    expect(await messagesOf(file, POPOVER)).toEqual([expect.stringContaining('Only the kit')]);
  });

  it.each([['bits-ui/components'], ['@internationalized/date']])('refuses %s outside the kit', async (name) => {
    const code = `import { parseDate } from '${name}';\n\nexport const x = parseDate;\n`;
    expect(await messagesOf('lib/admin/utils/__probe__.ts', code)).toHaveLength(1);
  });

  it.each([['lib/admin/components/popover/__probe__.ts'], ['lib/admin/components/popover/__probe__.svelte']])(
    'allows the library in the kit, in %s',
    async (file) => {
      expect(await messagesOf(file, POPOVER)).toEqual([]);
    }
  );

  it.each(['Dialog', 'AlertDialog'])("refuses the library's %s in the kit", async (name) => {
    const code = `import { ${name} } from 'bits-ui';\n\nexport const x = ${name};\n`;
    expect(await messagesOf('lib/admin/components/dialog/__probe__.ts', code)).toEqual([
      expect.stringContaining('AdminDialog')
    ]);
  });

  it('leaves the other import bans of a page in force', async () => {
    const [result] = await eslint.lintText(
      "import { writable } from 'svelte/store';\n\nexport const x = writable(0);\n",
      {
        filePath: path.join(SRC, 'routes/admin/__probe__.ts')
      }
    );
    expect(result.messages.map(({ ruleId }) => ruleId)).toContain('no-restricted-imports');
  });
});
