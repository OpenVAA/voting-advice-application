/**
 * The Edge Functions' environment of the `e2e-tests` job of `main.yaml`, and the runs of the `e2e-other-browsers` job.
 *
 * The local edge runtime reads `apps/supabase/supabase/functions/.env` when the stack starts and does not inherit the root env file, and a running edge runtime keeps the environment it booted with. Without the file, `account-access` throws at request time on its first required variable and every mailed-link flow of the suite times out. Two rules hold the `e2e-tests` job to that:
 *
 * - **env-before-start** — a step copies the tracked template `functions/.env.example` to `functions/.env` before the step that starts Supabase.
 * - **functions-log-on-failure** — a step guarded by `if: failure()` prints the run's functions log after the E2E run and before the stack is stopped, so that a failed run shows what the functions threw. The log is the file `tests/scripts/e2e-run.sh` writes into the run directory, and the run directory is the one the E2E run step passes as `--run-dir`. No step prints `docker logs` of the edge runtime container instead: by then the wrapper has restored the stack, so that container is a fresh one that served none of the run. The container is named after `project_id` of the stack's `config.toml`.
 *
 * The tests in the engines of Safari and Firefox, the video player's WebKit evidence among them, run in the `e2e-other-browsers` job alone, so without it nothing would report that they did not run. Its matrix names the projects, one a run, and three rules hold the job to them:
 *
 * - **runs-the-project** — one step sets `PLAYWRIGHT_OTHER_BROWSERS=1` and names exactly one project, the matrix's.
 * - **browser-before-run** — a step before it runs `yarn playwright install --with-deps`, which installs the browsers.
 * - **blocking** — neither the job nor that step has an `if` or a `continue-on-error` key, so it runs on every event the workflow runs on and a failure fails the build.
 *
 * Each rule is shown red on a mutated in-memory copy, so that its green result on the real file means something.
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jobSteps, parseWorkflow, workflowJobs } from './workflowGuards';
import type { WorkflowJob, WorkflowStep } from './workflowGuards';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const MAIN_YAML_TEXT = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'main.yaml'), 'utf8');
const CONFIG_TOML_TEXT = readFileSync(join(REPO_ROOT, 'apps', 'supabase', 'supabase', 'config.toml'), 'utf8');
const E2E_RUN_TEXT = readFileSync(join(REPO_ROOT, 'tests', 'scripts', 'e2e-run.sh'), 'utf8');

const JOB_ID = 'e2e-tests';
const ENV_STEP = "Configure the Edge Functions' environment";
const LOG_STEP = "Print the run's functions log";
const START_STEP = 'Start Supabase';
const RUN_STEP = 'Run E2E tests';
const STOP_STEP = 'Stop Supabase';
const COPY_COMMAND = 'cp apps/supabase/supabase/functions/.env.example apps/supabase/supabase/functions/.env';

/** The `project_id` of a `config.toml`, which names the stack's containers. */
function projectId(configToml: string): string {
  const match = /^project_id\s*=\s*"([^"]+)"\s*$/m.exec(configToml);
  if (!match) throw new Error('config.toml has no project_id');
  return match[1];
}

const EDGE_CONTAINER = `supabase_edge_runtime_${projectId(CONFIG_TOML_TEXT)}`;

/** The name of the functions log `e2e-run.sh` writes into its run directory. */
function functionsLogName(wrapper: string): string {
  const match = /> "\$RUN_DIR\/([^"/]+-functions\.log)"/.exec(wrapper);
  if (!match) throw new Error('e2e-run.sh writes no functions log into $RUN_DIR');
  return match[1];
}

const FUNCTIONS_LOG_NAME = functionsLogName(E2E_RUN_TEXT);

/** The job of the given id of a workflow text. */
function jobOf(text: string, jobId: string): WorkflowJob {
  const job = workflowJobs(parseWorkflow(text)).find(([id]) => id === jobId)?.[1];
  if (!job) throw new Error(`the workflow has no job ${jobId}`);
  return job;
}

/** The index of the step of the given name, or -1. */
function stepIndex(steps: Array<WorkflowStep>, name: string): number {
  return steps.findIndex((step) => step.name === name);
}

/** The violations of the two rules in the steps of the job, as `<rule>: <what>` strings. */
function violations(steps: Array<WorkflowStep>): Array<string> {
  const found: Array<string> = [];
  const start = stepIndex(steps, START_STEP);
  const copy = steps.findIndex((step) => typeof step.run === 'string' && step.run.trim() === COPY_COMMAND);
  if (copy === -1) found.push('env-before-start: no step copies the functions template');
  else if (start === -1 || copy > start) found.push(`env-before-start: the copy is not before "${START_STEP}"`);
  const run = stepIndex(steps, RUN_STEP);
  const stop = stepIndex(steps, STOP_STEP);
  const runDir = run === -1 ? undefined : runDirOf(steps[run]);
  if (!runDir) {
    found.push(`functions-log-on-failure: "${RUN_STEP}" passes no --run-dir`);
    return found;
  }
  const log = `${runDir}/${FUNCTIONS_LOG_NAME}`;
  const prints = steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => typeof step.run === 'string' && /\bcat\b/.test(step.run) && step.run.includes(log));
  if (prints.length === 0) found.push(`functions-log-on-failure: no step prints ${log}`);
  for (const { step, index } of prints) {
    if (step.if !== 'failure()') found.push('functions-log-on-failure: the log step is not guarded by if: failure()');
    if (stop === -1 || index < run || index > stop)
      found.push(`functions-log-on-failure: the log step is not between "${RUN_STEP}" and "${STOP_STEP}"`);
  }
  if (
    steps.some(
      (step) => typeof step.run === 'string' && /\bdocker logs\b/.test(step.run) && step.run.includes(EDGE_CONTAINER)
    )
  )
    found.push(
      `functions-log-on-failure: a step prints docker logs of ${EDGE_CONTAINER}, which the restored stack has replaced`
    );
  return found;
}

/** The `--run-dir` a step's command passes, without a trailing slash, or undefined. */
function runDirOf(step: WorkflowStep): string | undefined {
  if (typeof step.run !== 'string') return undefined;
  return /--run-dir\s+(\S+)/.exec(step.run)?.[1].replace(/\/+$/, '');
}

const STEPS = jobSteps(jobOf(MAIN_YAML_TEXT, JOB_ID));

/** A copy of the job's steps, each step copied too, so that a mutation leaves the parsed real file as it is. */
function stepsCopy(): Array<WorkflowStep> {
  return STEPS.map((step) => ({ ...step }));
}

describe('main.yaml e2e-tests: the Edge Functions environment', () => {
  it('names the edge runtime container after the project id of config.toml', () => {
    expect(EDGE_CONTAINER).toBe('supabase_edge_runtime_openvaa-local');
  });

  it("reads the functions log's path from the wrapper and the run step", () => {
    expect(FUNCTIONS_LOG_NAME).toBe('idp-functions.log');
    expect(runDirOf(STEPS[stepIndex(STEPS, RUN_STEP)])).toBe('tests/e2e-runs/ci');
  });

  it('finds no violation in the real file', () => {
    expect(violations(STEPS)).toEqual([]);
  });

  it('holds the copy directly before the stack starts and the log step directly after the run', () => {
    expect(stepIndex(STEPS, ENV_STEP)).toBe(stepIndex(STEPS, START_STEP) - 1);
    expect(stepIndex(STEPS, LOG_STEP)).toBe(stepIndex(STEPS, RUN_STEP) + 1);
  });

  it('is red on a copy where the copy step comes after the stack starts', () => {
    const steps = stepsCopy();
    const [copyStep] = steps.splice(stepIndex(steps, ENV_STEP), 1);
    steps.splice(stepIndex(steps, START_STEP) + 1, 0, copyStep);
    expect(violations(steps)).toEqual([`env-before-start: the copy is not before "${START_STEP}"`]);
  });

  it('is red on a copy where the log step has no if: failure()', () => {
    const steps = stepsCopy();
    const logStep = steps[stepIndex(steps, LOG_STEP)];
    expect(logStep.if).toBe('failure()');
    delete logStep.if;
    expect(violations(steps)).toEqual(['functions-log-on-failure: the log step is not guarded by if: failure()']);
  });

  it('is red on a copy where the log step prints the edge runtime container instead', () => {
    const steps = stepsCopy();
    steps[stepIndex(steps, LOG_STEP)].run = `docker logs --timestamps ${EDGE_CONTAINER}`;
    expect(violations(steps)).toEqual([
      'functions-log-on-failure: no step prints tests/e2e-runs/ci/idp-functions.log',
      `functions-log-on-failure: a step prints docker logs of ${EDGE_CONTAINER}, which the restored stack has replaced`
    ]);
  });

  it('is red on a copy where the run step writes another run directory', () => {
    const steps = stepsCopy();
    const runStep = steps[stepIndex(steps, RUN_STEP)];
    runStep.run = String(runStep.run).replace('--run-dir tests/e2e-runs/ci', '--run-dir tests/e2e-runs/ci-other');
    expect(violations(steps)).toEqual([
      'functions-log-on-failure: no step prints tests/e2e-runs/ci-other/idp-functions.log'
    ]);
  });
});

const BROWSERS_JOB_ID = 'e2e-other-browsers';
const MATRIX_PROJECT = '${{ matrix.project }}';
const INSTALL_COMMAND = 'yarn playwright install --with-deps';
const BLOCKING_KEYS = ['if', 'continue-on-error'];

/** The index of the step that runs the matrix's project with the variable set, or -1. */
function browsersRunIndex(steps: Array<WorkflowStep>): number {
  return steps.findIndex(
    ({ run }) =>
      typeof run === 'string' && /\bPLAYWRIGHT_OTHER_BROWSERS=1\s/.test(run) && projectsOf(run).includes(MATRIX_PROJECT)
  );
}

/** The values of a command's `--project` flags, a `${{ … }}` expression read whole. */
function projectsOf(command: string): Array<string> {
  return [...command.matchAll(/--project[ =]((?:\$\{\{.*?\}\}|\S)+)/g)].map((match) => match[1]);
}

/** The violations of the three rules in the other-browsers job, as `<rule>: <what>` strings. */
function browsersViolations(job: WorkflowJob): Array<string> {
  const steps = jobSteps(job);
  const at = browsersRunIndex(steps);
  if (at === -1)
    return [`runs-the-project: no step sets PLAYWRIGHT_OTHER_BROWSERS=1 and passes --project ${MATRIX_PROJECT}`];
  const found: Array<string> = [];
  const run = steps[at];
  const projects = projectsOf(String(run.run));
  if (projects.length !== 1) found.push(`runs-the-project: the run names ${projects.join(' and ')}`);
  if (!steps.slice(0, at).some((step) => typeof step.run === 'string' && step.run.trim() === INSTALL_COMMAND))
    found.push(`browser-before-run: no step before the run runs ${INSTALL_COMMAND}`);
  for (const key of BLOCKING_KEYS) {
    if (key in job) found.push(`blocking: the job has ${key}`);
    if (key in run) found.push(`blocking: the run step has ${key}`);
  }
  return found;
}

/** A copy of the real other-browsers job, mutated. The real job stays as it is. */
function mutatedBrowsersJob(mutate: (job: WorkflowJob, steps: Array<WorkflowStep>, runStep: WorkflowStep) => void) {
  const job = jobOf(MAIN_YAML_TEXT, BROWSERS_JOB_ID);
  const steps = jobSteps(job);
  mutate(job, steps, steps[browsersRunIndex(steps)]);
  return { ...job, steps };
}

describe('main.yaml e2e-other-browsers: the tests in the other browsers', () => {
  it('has a run for each project', () => {
    expect(jobOf(MAIN_YAML_TEXT, BROWSERS_JOB_ID).strategy).toMatchObject({
      matrix: { project: ['perm-question-video-webkit', 'perm-org-matching-webkit', 'perm-org-matching-firefox'] }
    });
  });

  it('finds no violation in the real file', () => {
    expect(browsersViolations(jobOf(MAIN_YAML_TEXT, BROWSERS_JOB_ID))).toEqual([]);
  });

  it.each([
    ['PLAYWRIGHT_OTHER_BROWSERS=1 ', ''],
    [`--project ${MATRIX_PROJECT}`, '--project perm-question-video']
  ])('is red on a copy whose run has %j replaced with %j', (from, to) => {
    const job = mutatedBrowsersJob((_job, _steps, runStep) => {
      runStep.run = String(runStep.run).replace(from, to);
    });
    expect(browsersViolations(job)).toEqual([
      `runs-the-project: no step sets PLAYWRIGHT_OTHER_BROWSERS=1 and passes --project ${MATRIX_PROJECT}`
    ]);
  });

  it('is red on a copy whose run names a second project', () => {
    const job = mutatedBrowsersJob((_job, _steps, runStep) => {
      runStep.run = `${String(runStep.run)} --project perm-question-video`;
    });
    expect(browsersViolations(job)).toEqual([
      `runs-the-project: the run names ${MATRIX_PROJECT} and perm-question-video`
    ]);
  });

  it('is red on a copy that installs the browsers after the run', () => {
    const job = mutatedBrowsersJob((_job, steps) => {
      const [install] = steps.splice(
        steps.findIndex((step) => step.run === INSTALL_COMMAND),
        1
      );
      steps.push(install);
    });
    expect(browsersViolations(job)).toEqual([`browser-before-run: no step before the run runs ${INSTALL_COMMAND}`]);
  });

  it.each(BLOCKING_KEYS)('is red on a copy with %s on the job, and on one with it on the run step', (key) => {
    const onJob = mutatedBrowsersJob((job) => {
      job[key] = true;
    });
    expect(browsersViolations(onJob)).toEqual([`blocking: the job has ${key}`]);
    const onStep = mutatedBrowsersJob((_job, _steps, runStep) => {
      runStep[key] = true;
    });
    expect(browsersViolations(onStep)).toEqual([`blocking: the run step has ${key}`]);
  });
});
