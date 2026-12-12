/**
 * Guards on the local actions under `.github/actions/`, and on Dependabot's reach of them.
 *
 * A local action runs inside the job that calls it, with that job's environment and permissions, so its steps obey the same step and line rules as a workflow's: every action pinned by a full commit SHA with its tag in a comment, no artifact upload, no privileged key name, no workflow expression in a run script, no checkout that keeps its credentials, no plan file outside `$RUNNER_TEMP` and every status read in an `||` list. actionlint checks an action's metadata when a linted workflow calls it, but not its steps, so the rules are checked here, each shown red on a mutated copy of the yarn-install action. Dependabot reads a workflow's actions from `/` alone, so its github-actions entry must also name the directories of the local actions for its security updates to reach their pins.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ACTION_RULES, actionViolations, loadWorkflow, parseWorkflow } from './workflowGuards';
import type { ActionRule } from './workflowGuards';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const ACTIONS_DIR = join(REPO_ROOT, '.github', 'actions');
const DEPENDABOT = join(REPO_ROOT, '.github', 'dependabot.yml');

/** The action the red copies mutate. */
const YARN_INSTALL = join(ACTIONS_DIR, 'yarn-install', 'action.yml');

/** A full-length commit SHA that pins no real release. */
const SOME_SHA = '0123456789abcdef0123456789abcdef01234567';

/** The cache action's restore, as the yarn-install action pins it. */
const PINNED_RESTORE = 'actions/cache/restore@55cc8345863c7cc4c66a329aec7e433d2d1c52a9';

/** The step of the yarn-install action before which the red copies insert a step. */
const RESTORE_STEP = '    - name: "Restore the Yarn cache"\n';

/** The directories of Dependabot's github-actions entry: the workflows' actions, and those of every local action. */
const ACTION_DIRECTORIES = ['/', '/.github/actions/*'];

/** The directories under `.github/actions/`, each a local action. */
function actionDirectories(): Array<string> {
  return readdirSync(ACTIONS_DIR).filter((name) => statSync(join(ACTIONS_DIR, name)).isDirectory());
}

/** `source` with the first match of `pattern` replaced; fails when nothing matched, so a copy is never the original. */
function mutate(source: string, pattern: string | RegExp, replacement: string): string {
  const mutated = source.replace(pattern, replacement);
  if (mutated === source) throw new Error(`the mutation found nothing to replace: ${String(pattern)}`);
  return mutated;
}

const { text } = loadWorkflow(YARN_INSTALL);

/** One mutated copy of the yarn-install action per rule of `ACTION_RULES`, each breaking that rule. */
const RED_COPIES: Array<{ rule: ActionRule; fault: string; copy: () => string }> = [
  {
    rule: 'action-composite',
    fault: 'the action runs as a JavaScript action',
    copy: () => mutate(text, /^ {2}using: composite$/m, '  using: node24')
  },
  {
    rule: 'action-run-shell',
    fault: 'a run step names no shell',
    copy: () => mutate(text, /\n {6}shell: bash\n/, '\n')
  },
  {
    rule: 'action-pinned-by-sha',
    fault: 'an action is pinned by tag',
    copy: () => mutate(text, PINNED_RESTORE, 'actions/cache/restore@v6.1.0')
  },
  {
    rule: 'no-artifact-upload',
    fault: 'a step uploads an artifact',
    copy: () =>
      mutate(
        text,
        RESTORE_STEP,
        `    - name: "Upload"\n      uses: actions/upload-artifact@${SOME_SHA} # v6\n      with:\n        name: cache\n        path: cache\n\n${RESTORE_STEP}`
      )
  },
  {
    rule: 'no-expression-in-run',
    fault: 'a run script echoes the job token',
    copy: () => mutate(text, /^( +)set -uo pipefail\n/m, '$1set -uo pipefail\n$1echo "${{ github.token }}"\n')
  },
  {
    rule: 'status-read-after-or',
    fault: 'the install status is read on the next line',
    copy: () => mutate(text, '2>&1 || install_exit=$?\n', '2>&1\n          install_exit=$?\n')
  },
  {
    rule: 'checkout-no-persisted-credentials',
    fault: 'a checkout keeps its credentials',
    copy: () =>
      mutate(
        text,
        RESTORE_STEP,
        `    - name: "Checkout"\n      uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\n\n${RESTORE_STEP}`
      )
  },
  {
    rule: 'action-tag-comment',
    fault: 'a uses: line has no tag comment',
    copy: () => mutate(text, `${PINNED_RESTORE} # v6.1.0`, PINNED_RESTORE)
  },
  {
    rule: 'no-privileged-key-name',
    fault: 'the text names a service-role key',
    copy: () => `${text}# SUPABASE_SERVICE_ROLE_KEY\n`
  },
  {
    rule: 'plan-file-in-runner-temp',
    fault: 'a run line writes a plan into the checkout',
    copy: () => mutate(text, /^( +)set -uo pipefail\n/m, '$1set -uo pipefail\n$1terraform plan -out=tfplan\n')
  }
];

describe('the local actions under .github/actions', () => {
  it('finds local actions, each directory holding an action.yml', () => {
    const directories = actionDirectories();
    expect(directories.length).toBeGreaterThan(0);
    for (const name of directories) {
      expect(statSync(join(ACTIONS_DIR, name, 'action.yml'), { throwIfNoEntry: false })?.isFile(), name).toBe(true);
    }
  });

  it.each(actionDirectories())('finds no violation of the action rules in %s', (name) => {
    const { doc, text: actionText } = loadWorkflow(join(ACTIONS_DIR, name, 'action.yml'));
    expect(actionViolations(doc, actionText)).toEqual([]);
  });
});

describe('the action rules are red on a faulty copy', () => {
  it('has one red copy for every rule', () => {
    expect(RED_COPIES.map(({ rule }) => rule).sort()).toEqual([...ACTION_RULES].sort());
  });

  for (const { rule, fault, copy } of RED_COPIES) {
    it(`is red on ${rule} when ${fault}`, () => {
      const mutated = copy();
      const violations = actionViolations(parseWorkflow(mutated), mutated);
      expect(violations.filter((violation) => violation.startsWith(`${rule}: `))).not.toEqual([]);
    });
  }
});

describe("Dependabot's reach of the local actions", () => {
  it('lists the root and every local action directory in its github-actions entry', () => {
    const updates = parseWorkflow(readFileSync(DEPENDABOT, 'utf8')).updates;
    const entries = (Array.isArray(updates) ? updates : []).filter(
      (entry: Record<string, unknown>) => entry['package-ecosystem'] === 'github-actions'
    );
    expect(entries).toHaveLength(1);
    const [entry] = entries as Array<Record<string, unknown>>;
    expect('directory' in entry).toBe(false);
    expect(entry.directories).toEqual(ACTION_DIRECTORIES);
  });
});
