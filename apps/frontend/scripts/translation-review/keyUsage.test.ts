// @vitest-environment node
/**
 * The key-usage map: where each message key is shown, which keys the Contestant App reaches through its import graph, and which keys are rendered in a box whose width limits a word.
 */

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildKeyUsage, NOT_FOUND } from './keyUsage.ts';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'key-usage-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/**
 * Write the sandbox's files.
 * @param files - File contents by path relative to the sandbox root.
 */
async function tree(files: Record<string, string>): Promise<void> {
  for (const [file, content] of Object.entries(files)) {
    const full = path.join(root, file);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, content);
  }
}

/** The namespaces of the sandbox's catalogue, one file each. */
const NAMESPACES = [
  'contestantApp.login',
  'contestantApp.home',
  'common',
  'components',
  'error',
  'maintenance',
  'feedback',
  'help',
  'about',
  'info',
  'adminApp.jobs',
  'authConfirm',
  'results'
];

/**
 * The sandbox's en catalogue: one file per namespace, each with a single leaf.
 */
function catalogue(): Record<string, string> {
  return Object.fromEntries(
    NAMESPACES.map((namespace) => [`messages/en/${namespace}.json`, JSON.stringify({ [namespace]: { x: 'X' } })])
  );
}

/**
 * Build the map over the sandbox.
 */
function build() {
  return buildKeyUsage({ srcDir: path.join(root, 'src'), messagesDir: path.join(root, 'messages') });
}

describe('buildKeyUsage', () => {
  it('maps a key to the route, gate, component, confirm page or Admin App screen that uses it', async () => {
    await tree({
      ...catalogue(),
      'src/routes/contestant/login/+page.svelte': "<h1>{t('contestantApp.login.title')}</h1>",
      'src/routes/contestant/(protected)/[entityType]/(nominated)/nominations/(edit)/details/+page.svelte':
        "<p>{t('contestantApp.home.details')}</p>",
      'src/lib/contestant/gates/SetPasswordGate.svelte': "<p>{t('contestantApp.home.setPassword')}</p>",
      'src/lib/components/X/X.svelte': "<p>{t('common.fromComponent')}</p>",
      'src/lib/components/X/index.ts': "export { default as X } from './X.svelte';",
      'src/routes/contestant/(protected)/settings/+page.svelte':
        "<script>import { X } from '#lib/components/X/index.ts';</script><X />",
      'src/routes/auth/confirm/+page.svelte': "<p>{t('authConfirm.title')}</p>",
      'src/lib/admin/jobs/Jobs.svelte': "<p>{t('adminApp.jobs.title')}</p>",
      'src/routes/admin/(protected)/jobs/+page.svelte': "<p>{t('adminApp.jobs.page')}</p>"
    });
    const usage = build();
    expect(usage.usageOf('contestantApp.login.title').whereShown).toBe('contestant/login');
    expect(usage.usageOf('contestantApp.home.details').whereShown).toBe('contestant/[entityType]/nominations/details');
    expect(usage.usageOf('contestantApp.home.setPassword').whereShown).toBe('gate: set-password');
    expect(usage.usageOf('common.fromComponent').whereShown).toBe('component X (used on: contestant/settings)');
    expect(usage.usageOf('authConfirm.title').whereShown).toBe('confirm page');
    expect(usage.usageOf('adminApp.jobs.title').whereShown).toMatch(/^Admin App/);
    expect(usage.usageOf('adminApp.jobs.page').whereShown).toBe('Admin App: admin/jobs');
  });

  it('finds a key held outside t(), resolves a template literal by its static parts and names an unused key', async () => {
    await tree({
      ...catalogue(),
      'src/lib/contestant/utils/rules.ts': "export const RULE = { message: 'common.password.tooShort' };",
      'src/routes/contestant/(protected)/+page.svelte': [
        '<script>import { RULE } from "#contestant/utils/rules.ts";</script>',
        '<p>{t(`contestantApp.home.intro.${textType}`)}</p>',
        '<p>{t(`common.${type}.singular`)}</p>'
      ].join('\n')
    });
    const usage = build();
    expect(usage.usageOf('common.password.tooShort').whereShown).toBe('module lib/contestant/utils/rules.ts');
    expect(usage.usageOf('common.password.tooShort').contestantApp).toBe(true);
    expect(usage.usageOf('contestantApp.home.intro.candidate').whereShown).toBe('contestant');
    expect(usage.usageOf('contestantApp.home.intro.organization.title').whereShown).toBe('contestant');
    expect(usage.usageOf('common.candidate.singular').whereShown).toBe('contestant');
    expect(usage.usageOf('common.candidate.plural').whereShown).toBe(NOT_FOUND);
    expect(usage.usageOf('common.unused').whereShown).toBe(NOT_FOUND);
    expect(usage.usageOf('common.unused').contestantApp).toBe(false);
  });

  it('skips paraglide output and test files', async () => {
    await tree({
      ...catalogue(),
      'src/lib/paraglide/messages.ts': "export const m = 'common.generated';",
      'src/routes/contestant/login/page.svelte.test.ts': "t('common.inTest');"
    });
    const usage = build();
    expect(usage.usageOf('common.generated').whereShown).toBe(NOT_FOUND);
    expect(usage.usageOf('common.inTest').whereShown).toBe(NOT_FOUND);
  });

  it('reports the width kind of a button label, a tab label, a radio label and a heading', async () => {
    await tree({
      ...catalogue(),
      'src/routes/contestant/login/+page.svelte': [
        '<Button variant="main" text={t(\'contestantApp.login.submit\')} />',
        "<Tabs tabs={[{ id: 'a', label: t('contestantApp.login.tab') }]} />",
        '<Radio name="mode" value="a" label={t(\'contestantApp.login.radio\')} />',
        '<h1 tabindex="-1">{t(\'contestantApp.login.title\')}</h1>',
        "<p>{t('contestantApp.login.body')}</p>"
      ].join('\n')
    });
    const usage = build();
    expect(usage.usageOf('contestantApp.login.submit').widthKind).toBe('button');
    expect(usage.usageOf('contestantApp.login.tab').widthKind).toBe('tab');
    expect(usage.usageOf('contestantApp.login.radio').widthKind).toBe('radio');
    expect(usage.usageOf('contestantApp.login.title').widthKind).toBe('h1');
    expect(usage.usageOf('contestantApp.login.body').widthKind).toBeUndefined();
  });

  it("marks a key the Contestant App reaches through its import graph, and not one only the voters' app uses", async () => {
    await tree({
      ...catalogue(),
      'src/routes/contestant/x/+page.svelte':
        "<script>import A from '../../../lib/dynamic-components/A/A.svelte';</script>",
      'src/lib/dynamic-components/A/A.svelte': "<script>import B from '$lib/components/B/B.svelte';</script>",
      'src/lib/components/B/B.svelte': "<p>{t('components.deep')}</p>",
      'src/routes/(voters)/results/+page.svelte': "<p>{t('results.voterOnly')}</p>"
    });
    const usage = build();
    expect(usage.usageOf('components.deep').contestantApp).toBe(true);
    expect(usage.usageOf('results.voterOnly').contestantApp).toBe(false);
    expect(usage.usageOf('results.voterOnly').whereShown).toBe('results');
  });

  it('follows barrels and subpath imports from the root layout and error view, across every namespace', async () => {
    await tree({
      ...catalogue(),
      'src/routes/+layout.svelte': "<script>import { MaintenancePage } from '#layouts/main/index.ts';</script>",
      'src/lib/layouts/main/index.ts': [
        "export { default as MaintenancePage } from './MaintenancePage.svelte';",
        "export * from './MaintenancePage.type';"
      ].join('\n'),
      'src/lib/layouts/main/MaintenancePage.svelte': "<h1>{t('maintenance.title')}</h1>",
      'src/lib/layouts/main/MaintenancePage.type.ts': "export const HELP = 'help.title';",
      'src/routes/+error.svelte': [
        "<script>import { FeedbackModal } from '#lib/dynamic-components/feedback/modal/index.ts';</script>",
        "<h1>{t('error.heading')}</h1>"
      ].join('\n'),
      'src/lib/dynamic-components/feedback/modal/index.ts':
        "export { default as FeedbackModal } from './FeedbackModal.svelte';",
      'src/lib/dynamic-components/feedback/modal/FeedbackModal.svelte':
        "<script>import type { Info } from '#types/info.ts';</script><p>{t('feedback.send')} {t('about.title')} {t('info.title')}</p>"
    });
    const usage = build();
    for (const key of [
      'maintenance.title',
      'error.heading',
      'feedback.send',
      'help.title',
      'about.title',
      'info.title'
    ])
      expect(usage.usageOf(key).contestantApp, key).toBe(true);
    expect(usage.usageOf('error.heading').whereShown).toBe('error view');
    expect(usage.usageOf('maintenance.title').whereShown).toBe(
      'component MaintenancePage (used on: every page (root layout))'
    );
  });
});
