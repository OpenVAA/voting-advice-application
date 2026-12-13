/**
 * Holds the lint job of `.github/workflows/main.yaml`, `frontend-and-shared-module-validation`, to the gates the
 * repository requires of it, asserted by step position rather than described.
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
