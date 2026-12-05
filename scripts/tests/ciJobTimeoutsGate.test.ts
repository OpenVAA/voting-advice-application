/**
 * Every job of every workflow under `.github/workflows/` sets a job-level `timeout-minutes`.
 *
 * Without one a job runs under GitHub's default of six hours, so a step that hangs holds a runner that long before the job fails. Each value
 * is sized from the job's durations in earlier CI runs, by the rule stated in a comment above the workflow's `jobs:` key. Only a key directly under the job
 * counts: a step-level `timeout-minutes` bounds that step alone and leaves the rest of the job unbounded. The reader the tests rely on is
 * run against made-up workflow text that it must flag.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');

const WORKFLOWS_DIR = resolve(REPO_ROOT, '.github/workflows');

/** Every workflow file, with its text. */
const WORKFLOWS = readdirSync(WORKFLOWS_DIR)
  .filter((file) => /\.ya?ml$/.test(file))
  .sort()
  .map((file) => ({ file, text: readFileSync(resolve(WORKFLOWS_DIR, file), 'utf8') }));

/**
 * The number of jobs a workflow defines, counted a second way: every job carries one job-level `runs-on:` or `uses:`, at the
 * indentation of a job's keys. The reader must find as many jobs, so that a job it misses is not passed over silently.
 */
function jobCount(text: string): number {
  return text.split('\n').filter((line) => /^ {4}(?:runs-on|uses):/.test(line)).length;
}
/** The largest value accepted, in minutes. */
const MAX_TIMEOUT_MINUTES = 180;

/** Each top-level job of a workflow, with the value of its job-level `timeout-minutes`, or undefined when it has none. Whole-line comments are dropped. */
function jobTimeouts(text: string): Array<{ name: string; timeout: string | undefined }> {
  const lines = text.split('\n').filter((line) => !/^\s*#/.test(line));
  const start = lines.indexOf('jobs:');
  if (start === -1) return [];
  const found: Array<{ name: string; timeout: string | undefined }> = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    const key = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(lines[i]);
    if (!key) continue;
    const after = lines.slice(i + 1);
    const next = after.findIndex((line) => /^ {0,2}\S/.test(line));
    const body = next === -1 ? after : after.slice(0, next);
    const timeout = body.map((line) => /^ {4}timeout-minutes:\s*(\S+)\s*$/.exec(line)).find((match) => match !== null);
    found.push({ name: key[1], timeout: timeout?.[1] });
  }
  return found;
}

/** The names of the jobs whose job-level timeout is missing or not a whole number from 1 to MAX_TIMEOUT_MINUTES. */
function unboundedJobs(text: string): Array<string> {
  return jobTimeouts(text)
    .filter(({ timeout }) => !/^[1-9]\d*$/.test(timeout ?? '') || Number(timeout) > MAX_TIMEOUT_MINUTES)
    .map(({ name }) => name);
}

const MADE_UP_WORKFLOW = [
  'name: made-up',
  'on: push',
  'jobs:',
  '  no-timeout:',
  '    runs-on: ubuntu-latest',
  '    steps:',
  '      - run: echo one',
  '  step-timeout-only:',
  '    runs-on: ubuntu-latest',
  '    steps:',
  '      - name: a bounded step',
  '        timeout-minutes: 5',
  '        run: echo two',
  '  # timeout-minutes: 10',
  '  commented-timeout:',
  '    runs-on: ubuntu-latest',
  '    # timeout-minutes: 10',
  '    steps:',
  '      - run: echo three',
  '  bounded:',
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 15',
  '    steps:',
  '      - run: echo four'
].join('\n');

describe('the job-timeout reader', () => {
  it('flags a job without the key, one that sets it on a step only and one whose key is commented out, and passes a bounded job', () => {
    expect(jobTimeouts(MADE_UP_WORKFLOW).map(({ name }) => name)).toEqual([
      'no-timeout',
      'step-timeout-only',
      'commented-timeout',
      'bounded'
    ]);
    expect(unboundedJobs(MADE_UP_WORKFLOW)).toEqual(['no-timeout', 'step-timeout-only', 'commented-timeout']);
  });

  it('flags a value that is not a whole number from 1 to the maximum', () => {
    for (const value of ['0', '-5', '2.5', '${{ inputs.minutes }}', String(MAX_TIMEOUT_MINUTES + 1)]) {
      expect(unboundedJobs(MADE_UP_WORKFLOW.replace('timeout-minutes: 15', `timeout-minutes: ${value}`))).toContain(
        'bounded'
      );
    }
  });
});

it('finds main.yaml among the workflow files', () => {
  expect(WORKFLOWS.map(({ file }) => file)).toContain('main.yaml');
});

describe.each(WORKFLOWS)('every $file job has a job-level timeout', ({ text }) => {
  const jobs = jobTimeouts(text);

  it('reads as many jobs as carry a job-level runs-on or uses', () => {
    expect(jobCount(text)).toBeGreaterThan(0);
    expect(jobs).toHaveLength(jobCount(text));
  });

  it.each(jobs)('$name sets timeout-minutes to a whole number from 1 to the maximum', ({ name }) => {
    expect(unboundedJobs(text)).not.toContain(name);
  });
});
