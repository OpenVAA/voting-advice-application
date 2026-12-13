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
