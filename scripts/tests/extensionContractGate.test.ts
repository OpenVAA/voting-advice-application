/**
 * The downstream contract guard's wiring and teeth.
 *
 * The surface half is checked in memory: the generator reads every file through an override, so a change is planted
 * in an export, a component's props, a writer method, a reserved name or the contract page without copying the tree.
 * The reservation half is checked against temporary git checkouts holding only the paths it reads: one shaped like
 * upstream with each reserved name planted, and one shaped like a downstream, which must pass with the reservations
 * skipped and fail on every reserved path once its marker is gone. The downstream-shaped one also fails on an import of
 * its `instance/admin/` that the contract does not allow.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CONTRACT_PAGE,
  contractShapeLines,
  readDocumentedLines,
  renderBlock,
  RESERVATIONS_SKIPPED,
  runGuard,
  surfaceFindings
} from '../lib/downstreamContractShape.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const GUARD_PATH = 'scripts/assert-downstream-contract.mjs';
const PAGE = join(REPO_ROOT, CONTRACT_PAGE);
const FRONTEND = join(REPO_ROOT, 'apps/frontend');
const DISPATCHER =
  'apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/+page.svelte';

/** Generating the lines builds a TypeScript program over the frontend: several seconds each. */
const SLOW = 120_000;

const TEMP_DIRS: Array<string> = [];
afterAll(() => {
  for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

let generated: Array<string>;
/** A contract page holding exactly the block `--print` prints. */
let fixturePage: string;

beforeAll(() => {
  const printed = spawnSync(process.execPath, [GUARD_PATH, '--print'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: SLOW
  });
  expect(printed.status, printed.stderr).toBe(0);
  fixturePage = `# Downstream contract\n\n${printed.stdout.trim()}\n`;
  generated = readDocumentedLines(fixturePage);
}, SLOW);

/**
 * An override answering the planted texts by absolute path, and the fixture page for the contract page.
 * @param plants - Absolute path → text.
 */
function override(plants: Record<string, string> = {}) {
  return (file: string): string | undefined => plants[file] ?? (file === PAGE ? fixturePage : undefined);
}

/**
 * The text of a file with one replacement, failing when the text is not there, so a plant cannot test nothing.
 * @param file - Absolute path.
 * @param from - The text replaced.
 * @param to - Its replacement.
 */
function planted(file: string, from: string, to: string): string {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(from)) throw new Error(`${file} does not hold ${from}`);
  return text.replace(from, to);
}

/**
 * The surface findings with the given plants.
 * @param plants - Absolute path → text.
 */
async function findingsWith(plants: Record<string, string>): Promise<Array<string>> {
  const lines = await contractShapeLines({ repoRoot: REPO_ROOT, readFile: override(plants) });
  return surfaceFindings(lines, generated);
}

/**
 * A temporary git checkout holding the given files, every one tracked.
 * @param files - Repository-relative path → text.
 */
function checkout(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'downstream-contract-'));
  TEMP_DIRS.push(dir);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

/** The paths the reservations read, as upstream has them. */
function upstreamShaped(): Record<string, string> {
  return {
    'instance/README.md': '# instance\n',
    'apps/frontend/messages/en/about.json': readFileSync(join(FRONTEND, 'messages/en/about.json'), 'utf8'),
    [DISPATCHER]: '<p></p>\n',
    'scripts/tests/hostedSettingsParityGate.test.ts': '\n'
  };
}

/** The files a downstream on the allowlist scheme tracks, as the real one does. */
const DOWNSTREAM_FILES: Record<string, string> = {
  '.github/upstream.conf': 'UPSTREAM_SHA=0\n',
  '.github/README.md': '# downstream\n',
  '.github/workflows/downstream-guard.yml': 'name: guard\n',
  '.claude/rules/x.md': '# rules\n',
  'instance/staticSettings.json': '{}\n',
  'instance/messages/en.json': '{}\n',
  'scripts/tests/downstreamGuard.test.ts': '\n',
  'scripts/sync-upstream.sh': '\n',
  'scripts/check-downstream-paths.sh': '\n'
};

describe('wiring', () => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };

  it('the script runs the guard and lint:check runs the script', () => {
    expect(pkg.scripts['assert:downstream-contract']).toBe(`node ${GUARD_PATH}`);
    expect(pkg.scripts['lint:check'].split('&&').map((link) => link.trim())).toContain(
      'yarn assert:downstream-contract'
    );
  });

  it('lint:check runs the guard after the typecheck that generates its configuration', () => {
    const links = pkg.scripts['lint:check'].split('&&').map((link) => link.trim());
    expect(links.indexOf('yarn assert:downstream-contract')).toBeGreaterThan(links.indexOf('yarn typecheck'));
  });
});

describe('the surface comparison', () => {
  it('generates the constants, the exports, the props, the named types and the writer methods', () => {
    for (const expected of [
      'constant EXTENSION_ROUTE_SEGMENT = "ext"',
      'constant NAV_ENTRY_FIELDS = ["page","label","icon"]',
      'module $extension export t: (key: TranslationKey | ExtensionMessageKey, params?: Record<string, unknown>) => string',
      'props ButtonProps.text: string',
      'outcome SetProjectStatusOutcome: { type: "project-limit"; }',
      'type SetUpAccountOptions.key: string',
      'type AdminNavEntry.label: `ext.${string}`',
      'type ProjectChoice.current: boolean'
    ])
      expect(generated).toContain(expected);
    expect(generated.some((line) => line.startsWith('method SupabaseAdminWriter.listPendingTasksAcross: '))).toBe(true);
    expect(generated.some((line) => line.startsWith('module $extension-server export createAdminWriter: '))).toBe(true);
    expect(generated.filter((line) => /\bany\b/.test(line))).toEqual([]);
  });

  it(
    'is green when the page documents exactly the generated lines',
    async () => {
      expect(await findingsWith({})).toEqual([]);
      const { code, out } = await runGuard({
        repoRoot: checkout(upstreamShaped()),
        surfaceRoot: REPO_ROOT,
        readFile: override()
      });
      expect(code, out.join('\n')).toBe(0);
    },
    SLOW
  );

  it(
    'finds an added export of $extension',
    async () => {
      const index = join(FRONTEND, 'src/lib/extension/index.ts');
      const findings = await findingsWith({
        [index]: `${readFileSync(index, 'utf8')}\nexport { hasAnyGrant } from '#lib/auth/index.ts';\n`
      });
      expect(findings).toEqual([expect.stringMatching(/^module \$extension: not documented: .*export hasAnyGrant: /)]);
    },
    SLOW
  );

  it(
    "finds a renamed member of a re-exported component's props",
    async () => {
      const file = join(FRONTEND, 'src/lib/components/button/Button.type.ts');
      const findings = await findingsWith({ [file]: planted(file, '  text: string;', '  label: string;') });
      expect(findings).toEqual(
        expect.arrayContaining([
          'props ButtonProps: not documented: props ButtonProps.label: string',
          'props ButtonProps: documented but not generated: props ButtonProps.text: string'
        ])
      );
    },
    SLOW
  );

  it(
    'finds a changed parameter of listPendingTasksAcross',
    async () => {
      const file = join(FRONTEND, 'src/lib/api/adapters/supabase/adminWriter/supabaseProjectAdminWriter.ts');
      const findings = await findingsWith({
        [file]: planted(
          file,
          '  }: PendingTasksAcrossQuery): Promise<PendingTasksAcrossOutcome> {',
          '  }: PendingTasksAcrossQuery, limit = 10): Promise<PendingTasksAcrossOutcome> {'
        )
      });
      expect(findings).toEqual(
        expect.arrayContaining([
          expect.stringMatching(
            /^method SupabaseAdminWriter: not documented: .*listPendingTasksAcross: .*limit\?: number/
          )
        ])
      );
    },
    SLOW
  );

  it(
    'finds an outcome a writer method newly answers',
    async () => {
      const file = join(FRONTEND, 'src/lib/api/adapters/supabase/adminWriter/accountAdminOutcomes.ts');
      const findings = await findingsWith({
        [file]: planted(
          file,
          "DeleteProjectOutcome = { type: 'success' }",
          "DeleteProjectOutcome = { type: 'success' } | { type: 'locked' }"
        )
      });
      expect(findings).toEqual([
        'outcome DeleteProjectOutcome: not documented: outcome DeleteProjectOutcome: { type: "locked"; }'
      ]);
    },
    SLOW
  );

  it(
    'finds a renamed navigation field in the reserved names',
    async () => {
      const file = join(FRONTEND, 'extensionContract.js');
      const findings = await findingsWith({
        [file]: planted(file, "['page', 'label', 'icon']", "['page', 'title', 'icon']")
      });
      expect(findings).toEqual([
        'constant NAV_ENTRY_FIELDS: not documented: constant NAV_ENTRY_FIELDS = ["page","title","icon"]',
        'constant NAV_ENTRY_FIELDS: documented but not generated: constant NAV_ENTRY_FIELDS = ["page","label","icon"]'
      ]);
    },
    SLOW
  );

  it('finds a line removed from the page', async () => {
    const removed = 'constant EXTENSION_STATIC_DIR = "ext"';
    const { code, out } = await runGuard({
      repoRoot: checkout(upstreamShaped()),
      surfaceRoot: REPO_ROOT,
      shapeLines: generated,
      readFile: (file) => (file === PAGE ? fixturePage.replace(`${removed}\n`, '') : undefined)
    });
    expect(code).toBe(1);
    expect(out).toContain(`downstream_contract: constant EXTENSION_STATIC_DIR: not documented: ${removed}`);
  });

  it.each([
    ['missing', (page: string) => page.replace('<!-- downstream-contract:end -->', '')],
    ['doubled', (page: string) => `${page}\n<!-- downstream-contract:begin -->\n`]
  ])('refuses a page whose marker is %s, naming the page', async (_label, edit) => {
    const { code, out } = await runGuard({
      repoRoot: checkout(upstreamShaped()),
      surfaceRoot: REPO_ROOT,
      shapeLines: generated,
      readFile: (file) => (file === PAGE ? edit(fixturePage) : undefined)
    });
    expect(code).toBe(1);
    expect(out.join('\n')).toContain(CONTRACT_PAGE);
  });

  it('refuses, naming it, when the configuration svelte-kit sync generates is missing', () => {
    const root = checkout({
      'apps/frontend/extensionContract.js': readFileSync(join(FRONTEND, 'extensionContract.js'), 'utf8')
    });
    copyFileSync(join(REPO_ROOT, 'package.json'), join(root, 'package.json'));
    const run = spawnSync(process.execPath, [GUARD_PATH, '--root', root], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      timeout: SLOW
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('apps/frontend/node_modules/$app/tsconfig.json is missing');
  });

  it('the contract page documents exactly the generated lines', () => {
    expect(readDocumentedLines(readFileSync(PAGE, 'utf8'))).toEqual(generated);
  });

  it('prints the block the page carries', () => {
    expect(renderBlock(generated)).toBe(fixturePage.slice(fixturePage.indexOf('<!--')).trim());
  });
});

describe('the reservations', () => {
  /**
   * The guard's findings on an upstream-shaped checkout with the given files added.
   * @param files - Repository-relative path → text.
   */
  async function reservationsWith(files: Record<string, string>) {
    return runGuard({
      repoRoot: checkout({ ...upstreamShaped(), ...files }),
      surfaceRoot: REPO_ROOT,
      shapeLines: generated,
      readFile: override()
    });
  }

  it.each([
    [
      'an upstream static/ext/ file',
      { 'apps/frontend/static/ext/mark.svg': '<svg/>' },
      'reservations: static: apps/frontend/static/ext exists'
    ],
    [
      'an upstream ext. namespace',
      { 'apps/frontend/messages/en/ext.upstream.json': '{"ext.upstream":{"a":"A"}}' },
      "reservations: messages: apps/frontend/messages/en/ext.upstream.json is named for a namespace beginning 'ext.'"
    ],
    [
      'an upstream catalogue key ext',
      { 'apps/frontend/messages/en/other.json': '{"ext":{"a":"A"}}' },
      "reservations: messages: apps/frontend/messages/en/other.json holds the top-level key 'ext'"
    ],
    [
      'an added instance/ file',
      { 'instance/staticSettings.json': '{}' },
      'reservations: instance: instance/staticSettings.json is tracked'
    ],
    [
      'an ext route directory beside the dispatcher',
      { 'apps/frontend/src/routes/(voters)/ext/+page.svelte': '<p></p>' },
      "reservations: routes: apps/frontend/src/routes/(voters)/ext/+page.svelte lies under a route directory 'ext'"
    ]
  ])('finds %s', async (_label, files, expected) => {
    const { code, out } = await reservationsWith(files);
    expect(code).toBe(1);
    expect(
      out.some((line) => line.startsWith(`downstream_contract: ${expected}`)),
      out.join('\n')
    ).toBe(true);
  });

  it('skips the reservations in a downstream-shaped checkout, which is green', async () => {
    const { code, out } = await reservationsWith(DOWNSTREAM_FILES);
    expect(code, out.join('\n')).toBe(0);
    expect(out).toContain(RESERVATIONS_SKIPPED);
  });

  it('accepts the public modules, the framework and relative paths inside the overlay in a downstream', async () => {
    const { code, out } = await reservationsWith({
      ...DOWNSTREAM_FILES,
      'instance/admin/pages/x/Page.svelte':
        "<script lang=\"ts\">\n  import { t } from '$extension';\n  import { onMount } from 'svelte';\n  import { page } from '$app/state';\n  import { rows } from '../../lib/rows';\n</script>\n",
      'instance/admin/pages/x/page.server.ts':
        "import { createAdminWriter } from '$extension-server';\nimport { fail } from '@sveltejs/kit';\n",
      'instance/admin/lib/rows.ts': 'export const rows = [];\n'
    });
    expect(code, out.join('\n')).toBe(0);
  });

  it('names each import of a downstream overlay the contract does not allow, and reads no file outside admin/', async () => {
    const { code, out } = await reservationsWith({
      ...DOWNSTREAM_FILES,
      'instance/admin/pages/x/Page.svelte':
        '<script lang="ts">\n  import Button from \'#lib/components/button/Button.svelte\';\n</script>\n',
      'instance/admin/lib/a.ts': "export { b } from '../../../apps/frontend/src/lib/b';\n",
      'instance/admin/lib/c.ts': "const d = await import('zod');\n",
      'instance/tests/e.test.ts': "import { test } from 'vitest';\n"
    });
    expect(code).toBe(1);
    expect(out.filter((line) => line.startsWith('downstream_contract: imports: ')).sort()).toEqual([
      "downstream_contract: imports: instance/admin/lib/a.ts imports '../../../apps/frontend/src/lib/b', which the contract does not allow",
      "downstream_contract: imports: instance/admin/lib/c.ts imports 'zod', which the contract does not allow",
      "downstream_contract: imports: instance/admin/pages/x/Page.svelte imports '#lib/components/button/Button.svelte', which the contract does not allow"
    ]);
  });

  it('names every reserved path of the same checkout once its marker is gone', async () => {
    const { '.github/upstream.conf': _marker, ...withoutMarker } = DOWNSTREAM_FILES;
    const { code, out } = await reservationsWith(withoutMarker);
    expect(code).toBe(1);
    expect(out).not.toContain(RESERVATIONS_SKIPPED);
    for (const file of Object.keys(withoutMarker))
      expect(
        out.some((line) => line.includes(` ${file} is tracked`)),
        file
      ).toBe(true);
  });
});
