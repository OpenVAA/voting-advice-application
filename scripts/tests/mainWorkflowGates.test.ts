/**
 * Holds the lint job of `.github/workflows/main.yaml`, `frontend-and-shared-module-validation`, to the gates the
 * repository requires of it, asserted by step position rather than described, and holds every job of the installing
 * workflows to the local yarn-install action.
 *
 * The workflow is read as text, line by line: the scripts workspace declares no YAML parser, and the steps this file
 * asserts are all single-line `name:`, `run:` and `uses:` keys.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');
const MAIN_WORKFLOW = readFileSync(resolve(REPO_ROOT, '.github/workflows/main.yaml'), 'utf8');

const LINT_JOB = 'frontend-and-shared-module-validation';

/** One step of a job: the single-line values of its `name:`, `run:` and `uses:` keys. A `run: |` block yields `|`. */
interface WorkflowStep {
  name?: string;
  run?: string;
  uses?: string;
}

/**
 * The steps of a job in `.github/workflows/main.yaml`, in order: from its key down to the next top-level job key, with
 * whole-line comments dropped. A step starts at a `- ` line indented one level below `steps:`.
 */
function jobSteps(job: string): Array<WorkflowStep> {
  const lines = MAIN_WORKFLOW.split('\n').filter((line) => !/^\s*#/.test(line));
  const start = lines.indexOf(`  ${job}:`);
  if (start === -1) return [];
  const after = lines.slice(start + 1);
  const next = after.findIndex((line) => /^ {2}\S/.test(line));
  const body = next === -1 ? after : after.slice(0, next);
  const stepsAt = body.findIndex((line) => /^\s+steps:\s*$/.test(line));
  if (stepsAt === -1) return [];
  const stepIndent = `${/^(\s*)/.exec(body[stepsAt])?.[1] ?? ''}  - `;
  const steps: Array<WorkflowStep> = [];
  for (const line of body.slice(stepsAt + 1)) {
    if (line.startsWith(stepIndent)) steps.push({});
    const current = steps.at(-1);
    const match = /^\s*(?:-\s+)?(name|run|uses):\s*(.*)$/.exec(line);
    if (!current || !match) continue;
    const key = match[1] as keyof WorkflowStep;
    if (current[key] === undefined) current[key] = match[2].trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return steps;
}

describe(`main.yaml ${LINT_JOB}`, () => {
  const steps = jobSteps(LINT_JOB);
  const install = steps.findIndex((step) => step.uses === './.github/actions/yarn-install');
  const build = steps.findIndex((step) => step.run === 'yarn build');

  it('installs the dependencies and builds', () => {
    expect(install).toBeGreaterThanOrEqual(0);
    expect(build).toBeGreaterThan(install);
  });

  it('runs `yarn dedupe --check` after the install and before the build', () => {
    const dedupe = steps.findIndex((step) => step.run === 'yarn dedupe --check');
    expect(dedupe).toBeGreaterThan(install);
    expect(dedupe).toBeLessThan(build);
  });
});

/**
 * The `paths-ignore` entries of one trigger under the workflow's `on:` block: the list items below its `paths-ignore:`
 * key, up to the next key at the same or a shallower indent. Whole-line comments are dropped.
 */
function triggerPathsIgnore(trigger: 'push' | 'pull_request'): Array<string> {
  const lines = MAIN_WORKFLOW.split('\n').filter((line) => !/^\s*#/.test(line));
  const onAt = lines.indexOf('on:');
  const onEnd = lines.findIndex((line, i) => i > onAt && /^\S/.test(line));
  const on = lines.slice(onAt + 1, onEnd === -1 ? undefined : onEnd);
  const triggerAt = on.indexOf(`  ${trigger}:`);
  if (triggerAt === -1) return [];
  const afterTrigger = on.slice(triggerAt + 1);
  const triggerEnd = afterTrigger.findIndex((line) => /^ {2}\S/.test(line));
  const body = triggerEnd === -1 ? afterTrigger : afterTrigger.slice(0, triggerEnd);
  const ignoreAt = body.findIndex((line) => /^ {4}paths-ignore:\s*$/.test(line));
  if (ignoreAt === -1) return [];
  const entries: Array<string> = [];
  for (const line of body.slice(ignoreAt + 1)) {
    const item = /^ {6}- (.*)$/.exec(line);
    if (!item) break;
    entries.push(item[1].trim().replace(/^(["'])(.*)\1$/, '$2'));
  }
  return entries;
}

describe('main.yaml triggers', () => {
  // Unit tests read CLAUDE.md, tests/README.md and package READMEs, and the docs link check reads the docs pages, so a
  // Markdown-only change must start a run. Only the planning tree's Markdown, which no CI step reads, is ignored; its other
  // files still start a run, so the secret scan sees them.
  for (const trigger of ['push', 'pull_request'] as const) {
    it(`${trigger} ignores only the Markdown under .planning/`, () => {
      const ignored = triggerPathsIgnore(trigger);
      expect(ignored).toContain('.planning/**/*.md');
      expect(ignored).not.toContain('.planning/**');
      expect(ignored.filter((entry) => entry.endsWith('.md'))).toEqual(['.planning/**/*.md']);
    });
  }
});

describe(`main.yaml ${LINT_JOB} docs link check`, () => {
  it('runs `validate:links --check` after `yarn lint:check`', () => {
    const steps = jobSteps(LINT_JOB);
    const lint = steps.findIndex((step) => step.run === 'yarn lint:check');
    const links = steps.findIndex((step) => step.run === 'yarn workspace @openvaa/docs validate:links --check');
    expect(lint).toBeGreaterThanOrEqual(0);
    expect(links).toBeGreaterThan(lint);
  });
});

/** The workflows whose jobs install the dependencies. */
const INSTALLING_WORKFLOWS = ['main.yaml', 'docs.yml', 'release.yml', 'deploy.yml'] as const;
const YARN_INSTALL_ACTION = './.github/actions/yarn-install';

/** One step of a job: its `uses:` value, if any, and its whole-comment-free lines. */
interface RawStep {
  uses?: string;
  lines: Array<string>;
}

/**
 * The jobs of a workflow's text, each with its steps in order. A job is a two-space key below `jobs:`; a step starts at
 * a `- ` line indented one level below the job's `steps:`. Whole-line comments are dropped.
 */
function workflowJobs(text: string): Array<{ job: string; steps: Array<RawStep> }> {
  const lines = text.split('\n').filter((line) => !/^\s*#/.test(line));
  const jobsAt = lines.indexOf('jobs:');
  if (jobsAt === -1) return [];
  const jobsEnd = lines.findIndex((line, i) => i > jobsAt && /^\S/.test(line));
  const body = lines.slice(jobsAt + 1, jobsEnd === -1 ? undefined : jobsEnd);
  const jobs: Array<{ job: string; steps: Array<RawStep> }> = [];
  let stepIndent: string | undefined;
  for (const line of body) {
    const jobKey = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (jobKey) {
      jobs.push({ job: jobKey[1], steps: [] });
      stepIndent = undefined;
      continue;
    }
    const current = jobs.at(-1);
    if (!current) continue;
    const steps = /^(\s+)steps:\s*$/.exec(line);
    if (steps) {
      stepIndent = `${steps[1]}  - `;
      continue;
    }
    if (stepIndent === undefined) continue;
    if (line.startsWith(stepIndent)) current.steps.push({ lines: [] });
    const step = current.steps.at(-1);
    if (!step) continue;
    step.lines.push(line);
    const uses = /^\s*(?:-\s+)?uses:\s*(\S+)/.exec(line);
    if (uses && step.uses === undefined) step.uses = uses[1];
  }
  return jobs;
}

/** True when a step runs a `yarn` command: a line whose command, or whose key's value, starts with `yarn `. */
function runsYarn(step: RawStep): boolean {
  return step.lines.some((line) => /^\s*(?:-\s+)?(?:[\w-]+:\s*)?yarn\s/.test(line));
}

/**
 * The violations of the yarn-install rule by one workflow's text: in every job that runs a `yarn` command, the local
 * yarn-install action comes before the first such step, and `actions/setup-node` comes before the action, because the
 * install's preinstall guard rejects a Node below engines.node. A workflow may not name `threeal/setup-yarn-action`.
 */
function yarnInstallViolations(file: string, text: string): Array<string> {
  const violations: Array<string> = [];
  if (text.includes('threeal/setup-yarn-action')) violations.push(`${file}: names threeal/setup-yarn-action`);
  for (const { job, steps } of workflowJobs(text)) {
    const firstYarn = steps.findIndex(runsYarn);
    if (firstYarn === -1) continue;
    const install = steps.findIndex((step) => step.uses === YARN_INSTALL_ACTION);
    const node = steps.findIndex((step) => step.uses?.startsWith('actions/setup-node@'));
    if (install === -1 || install > firstYarn)
      violations.push(`${file} ${job}: runs yarn before, or without, ${YARN_INSTALL_ACTION}`);
    else if (node === -1 || node > install)
      violations.push(`${file} ${job}: ${YARN_INSTALL_ACTION} runs before Node is set up`);
  }
  return violations;
}

describe('yarn-install action in every installing job', () => {
  for (const file of INSTALLING_WORKFLOWS) {
    it(`${file}: every job that runs yarn installs through ${YARN_INSTALL_ACTION}, after setup-node`, () => {
      const text = readFileSync(resolve(REPO_ROOT, '.github/workflows', file), 'utf8');
      expect(yarnInstallViolations(file, text)).toEqual([]);
    });
  }

  it('main.yaml has installing jobs, and node-engine-range-negative-control runs no yarn', () => {
    const jobs = workflowJobs(MAIN_WORKFLOW);
    expect(jobs.filter(({ steps }) => steps.some(runsYarn)).length).toBeGreaterThanOrEqual(5);
    const control = jobs.find(({ job }) => job === 'node-engine-range-negative-control');
    expect(control?.steps.length).toBeGreaterThan(0);
    expect(control?.steps.some(runsYarn)).toBe(false);
  });

  it('a job that swaps the action for threeal/setup-yarn-action is named', () => {
    const planted = MAIN_WORKFLOW.replace(
      /( {2}sql-lint:[\s\S]*?)uses: \.\/\.github\/actions\/yarn-install/,
      '$1uses: threeal/setup-yarn-action@v2'
    );
    expect(planted).not.toBe(MAIN_WORKFLOW);
    expect(yarnInstallViolations('main.yaml', planted)).toEqual([
      'main.yaml: names threeal/setup-yarn-action',
      `main.yaml sql-lint: runs yarn before, or without, ${YARN_INSTALL_ACTION}`
    ]);
  });

  it('a job whose install precedes setup-node is named', () => {
    const planted = MAIN_WORKFLOW.replace(
      /( {2}dependency-audit:[\s\S]*?)( {6}- name: Setup Node\.js 24\.21\.0\n(?: {8}.*\n)+\n)( {6}- name: "Install the dependencies"\n {8}uses: \.\/\.github\/actions\/yarn-install\n\n)/,
      '$1$3$2'
    );
    expect(planted).not.toBe(MAIN_WORKFLOW);
    expect(yarnInstallViolations('main.yaml', planted)).toEqual([
      `main.yaml dependency-audit: ${YARN_INSTALL_ACTION} runs before Node is set up`
    ]);
  });
});

const WRAPPER = 'tests/scripts/e2e-run.sh';

/** The value of one single-line key of a step (`name`, `if`, `run`), unquoted, or undefined. */
function stepKey(step: RawStep, key: string): string | undefined {
  for (const line of step.lines) {
    const match = new RegExp(`^\\s*(?:-\\s+)?${key}:\\s*(.*)$`).exec(line);
    if (match) return match[1].trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return undefined;
}

/**
 * The violations of the wrapper-restore rule by one workflow's text. `--no-restore` leaves the stack without its edge
 * runtime, and the next wrapper run refuses such a stack, so in every job: a wrapper run followed by another wrapper run
 * does not pass `--no-restore`, and the last wrapper run passes it and is followed by no step that runs a command except
 * `Stop Supabase`, which runs `if: always()`.
 */
function noRestoreViolations(file: string, text: string): Array<string> {
  const violations: Array<string> = [];
  for (const { job, steps } of workflowJobs(text)) {
    const wrapperAt = steps.flatMap((step, i) => (step.lines.some((line) => line.includes(WRAPPER)) ? [i] : []));
    for (const [n, at] of wrapperAt.entries()) {
      const name = stepKey(steps[at], 'name');
      const noRestore = steps[at].lines.some((line) => line.includes(WRAPPER) && /\s--no-restore(\s|$)/.test(line));
      if (n < wrapperAt.length - 1) {
        if (noRestore) violations.push(`${file} ${job} "${name}": passes --no-restore before another wrapper run`);
        continue;
      }
      if (!noRestore) violations.push(`${file} ${job} "${name}": the last wrapper run does not pass --no-restore`);
      const later = steps.slice(at + 1).filter((step) => stepKey(step, 'run') !== undefined);
      const stop = later.find((step) => stepKey(step, 'name') === 'Stop Supabase');
      if (!stop || stepKey(stop, 'if') !== 'always()')
        violations.push(`${file} ${job} "${name}": not followed by Stop Supabase with if: always()`);
      for (const step of later.filter((s) => s !== stop))
        violations.push(`${file} ${job} "${name}": followed by "${stepKey(step, 'name')}", which runs a command`);
    }
  }
  return violations;
}

describe('the E2E wrapper runs and --no-restore', () => {
  const MAIN_RUN = 'run: tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/ci --no-db-reset --no-watch';

  it('main.yaml: each wrapper run skips the restore exactly when the stack is stopped next', () => {
    expect(noRestoreViolations('main.yaml', MAIN_WORKFLOW)).toEqual([]);
  });

  it('main.yaml: e2e-visual and the consent-free run pass --no-restore, the main E2E run does not', () => {
    const visual = jobSteps('e2e-visual').filter((step) => step.run?.includes(WRAPPER));
    const e2e = jobSteps('e2e-tests').filter((step) => step.run?.includes(WRAPPER));
    expect(visual.map((step) => step.run?.includes('--no-restore'))).toEqual([true]);
    expect(e2e.map((step) => step.run?.includes('--no-restore'))).toEqual([false, true]);
  });

  it('a last wrapper run without --no-restore is named', () => {
    const planted = MAIN_WORKFLOW.replace(/(--project visual-regression) --no-restore/, '$1');
    expect(planted).not.toBe(MAIN_WORKFLOW);
    expect(noRestoreViolations('main.yaml', planted)).toEqual([
      'main.yaml e2e-visual "Run visual regression tests (blocking)": the last wrapper run does not pass --no-restore'
    ]);
  });

  it('--no-restore before another wrapper run is named', () => {
    const planted = MAIN_WORKFLOW.replace(MAIN_RUN, `${MAIN_RUN} --no-restore`);
    expect(planted).not.toBe(MAIN_WORKFLOW);
    expect(noRestoreViolations('main.yaml', planted)).toEqual([
      'main.yaml e2e-tests "Run E2E tests": passes --no-restore before another wrapper run'
    ]);
  });

  it('a command between the last wrapper run and Stop Supabase is named', () => {
    const planted = MAIN_WORKFLOW.replace(
      /( {6}- name: "Stop Supabase"\n {8}if: always\(\)\n {8}working-directory: apps\/supabase\n {8}run: supabase stop\n\n {2}# A standing negative control)/,
      '      - name: "Read the stack"\n        run: docker ps\n\n$1'
    );
    expect(planted).not.toBe(MAIN_WORKFLOW);
    expect(noRestoreViolations('main.yaml', planted)).toEqual([
      'main.yaml e2e-visual "Run visual regression tests (blocking)": followed by "Read the stack", which runs a command'
    ]);
  });
});
