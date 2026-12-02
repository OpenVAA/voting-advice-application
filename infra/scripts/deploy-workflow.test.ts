/**
 * Guards on `.github/workflows/deploy.yml`, the gated deploy of the deployment the resolve job picks.
 *
 * The workflow applies to a deployment's AWS account and pushes migrations to its persistent Supabase project, and its log is public, so its triggers, its gate, the order of its stages, where each secret reaches and its alert are checked here rather than by its first run. The shared rules of `workflowGuards.ts` are shown red in `infra-plan-workflow.test.ts`; the rules particular to this file are shown red below on mutated copies of its text.
 */

import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jobSteps, loadWorkflow, parseWorkflow, sharedViolations, workflowJobs } from './workflowGuards';
import type { WorkflowDocument, WorkflowJob, WorkflowStep } from './workflowGuards';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'deploy.yml');

const { doc, text } = loadWorkflow(WORKFLOW);

/** The resolve job's output naming the AWS root of the resolved deployment. */
const RESOLVED_AWS_ROOT = '${{ needs.resolve.outputs.aws_root }}';
/** The outputs of the resolve job, in the order the resolver prints them. */
const RESOLVE_OUTPUTS = [
  'key',
  'github_environment',
  'github_destroy_environment',
  'domain',
  'smoke',
  'aws_account_id',
  'aws_region',
  'state_bucket',
  'aws_root',
  'supabase_root',
  'state_key',
  'supabase_state_key',
  'deploy_role_arn',
  'plan_role_arn',
  'topic_arn',
  'cluster_name',
  'service_name',
  'destroy_branch',
  'destroy_confirm'
];

/** The ids of the gated job's stage steps, in the order they must run. */
const STAGE_ORDER = [
  'build',
  'plan',
  'migrations',
  'settings',
  'functions',
  'apply',
  'stable',
  'smoke',
  'served-build',
  'alert'
];

/** The Supabase root the database steps verify the server against, relative to the repository root; pinned by `supabase-ca.test.ts`. */
const ROOT_CA_PATH = 'infra/certs/supabase-root-2021-ca.crt';

/** The prefix of `PGSSLROOTCERT` in the database steps, so the root is found by an absolute path whatever the step's directory. */
const WORKSPACE_PREFIX = '${{ github.workspace }}/';

/** The ids of the steps that connect to the database through the session pooler. */
const DATABASE_STEPS = ['migrations', 'settings'];

/** The exact environment of the settings check: the session pooler connection verifying the server against the committed root, and the database password alone. */
const SETTINGS_ENV = {
  REF: '${{ steps.link.outputs.ref }}',
  PGHOST: '${{ vars.SUPABASE_POOLER_HOST }}',
  PGPORT: '5432',
  PGDATABASE: 'postgres',
  PGCONNECT_TIMEOUT: '10',
  PGSSLMODE: 'verify-full',
  PGSSLROOTCERT: `${WORKSPACE_PREFIX}${ROOT_CA_PATH}`,
  PGPASSWORD: '${{ secrets.SUPABASE_DB_PASSWORD }}'
};

/** The exact environment of the migrations push: the settings check's connection, plus the link outputs, the deploy environment and the CLI's two secrets. */
const MIGRATIONS_ENV = {
  REF: '${{ steps.link.outputs.ref }}',
  WORKDIR: '${{ steps.link.outputs.workdir }}',
  DEPLOYMENT_KEY: '${{ needs.resolve.outputs.key }}',
  OPENVAA_DEPLOY_ENVIRONMENT: '${{ vars.DEPLOY_ENVIRONMENT }}',
  PGHOST: '${{ vars.SUPABASE_POOLER_HOST }}',
  PGPORT: '5432',
  PGDATABASE: 'postgres',
  PGCONNECT_TIMEOUT: '10',
  PGSSLMODE: 'verify-full',
  PGSSLROOTCERT: `${WORKSPACE_PREFIX}${ROOT_CA_PATH}`,
  PGPASSWORD: '${{ secrets.SUPABASE_DB_PASSWORD }}',
  SUPABASE_DB_PASSWORD: '${{ secrets.SUPABASE_DB_PASSWORD }}',
  SUPABASE_ACCESS_TOKEN: '${{ secrets.SUPABASE_ACCESS_TOKEN }}'
};

/** The job `id` of a workflow; fails the test when it is absent. */
function jobOf(source: WorkflowDocument, id: string): WorkflowJob {
  const found = workflowJobs(source).find(([jobId]) => jobId === id);
  if (!found) throw new Error(`deploy.yml has no job ${id}`);
  return found[1];
}

/** The steps of a job of a workflow. */
function stepsOf(source: WorkflowDocument, id: string): Array<WorkflowStep> {
  return jobSteps(jobOf(source, id));
}

/** The step with `id` in a list of steps; fails the test when it is absent. */
function stepWithId(steps: Array<WorkflowStep>, id: string): WorkflowStep {
  const step = steps.find((candidate) => candidate.id === id);
  if (!step) throw new Error(`the deploy job has no step with id ${id}`);
  return step;
}

/** The `run:` script of a step, or an empty string. */
function runOf(step: WorkflowStep): string {
  return typeof step.run === 'string' ? step.run : '';
}

/** The `env` mapping of a step, or an empty one. */
function envOf(step: WorkflowStep): Record<string, unknown> {
  return typeof step.env === 'object' && step.env !== null && !Array.isArray(step.env)
    ? (step.env as Record<string, unknown>)
    : {};
}

/** The job's own token, in either of the two forms a workflow can name it. */
const JOB_TOKEN = /github\.token|secrets\.GITHUB_TOKEN/;

/** The `<job>/<step>` of every step of a workflow text whose `env`, `with` or `run:` names the job's own token. */
function jobTokenHolders(source: string): Array<string> {
  return workflowJobs(parseWorkflow(source)).flatMap(([jobId, job]) =>
    jobSteps(job).flatMap((step, index) =>
      [JSON.stringify(step.env ?? {}), JSON.stringify(step.with ?? {}), runOf(step)].some((part) =>
        JOB_TOKEN.test(part)
      )
        ? [`${jobId}/${String(step.id ?? index)}`]
        : []
    )
  );
}

/** Whether the step `id` of the deploy job of a workflow text has exactly the environment `expected`. */
function stepEnvHolds(source: string, id: string, expected: Record<string, string>): boolean {
  const env = envOf(stepWithId(stepsOf(parseWorkflow(source), 'deploy'), id));
  const keys = Object.keys(expected);
  return Object.keys(env).length === keys.length && keys.every((key) => env[key] === expected[key]);
}

/** Whether the settings step of a workflow text has exactly the environment `SETTINGS_ENV`. */
function settingsEnvHolds(source: string): boolean {
  return stepEnvHolds(source, 'settings', SETTINGS_ENV);
}

/** Whether the migrations step of a workflow text has exactly the environment `MIGRATIONS_ENV`. */
function migrationsEnvHolds(source: string): boolean {
  return stepEnvHolds(source, 'migrations', MIGRATIONS_ENV);
}

/**
 * Whether the database steps of a workflow text name one root that exists: each step's `PGSSLROOTCERT` is `WORKSPACE_PREFIX` followed by a path, the path is the same in every step, and a file is at that path under the repository root.
 */
function rootCaPathHolds(source: string): boolean {
  const steps = stepsOf(parseWorkflow(source), 'deploy');
  const paths = DATABASE_STEPS.map((id) => {
    const value = envOf(stepWithId(steps, id)).PGSSLROOTCERT;
    return typeof value === 'string' && value.startsWith(WORKSPACE_PREFIX) ? value.slice(WORKSPACE_PREFIX.length) : '';
  });
  return paths.every((path) => path !== '' && path === paths[0]) && existsSync(join(REPO_ROOT, paths[0]));
}

/** The minutes after which the runner cuts off the settings check, well above a connection timeout and one read. */
const SETTINGS_TIMEOUT_MINUTES = 2;

/** Whether the settings step of a workflow text is cut off after `SETTINGS_TIMEOUT_MINUTES`. */
function settingsTimeoutHolds(source: string): boolean {
  const settings = stepWithId(stepsOf(parseWorkflow(source), 'deploy'), 'settings');
  return settings['timeout-minutes'] === SETTINGS_TIMEOUT_MINUTES;
}

/** The block of the settings check's script that ends the run with status 1 on any status of psql but 0. */
const SETTINGS_FAILS_RUN = /^if \[ "\$settings_exit" -ne 0 \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*fi$/m;

/**
 * Whether the settings step of a workflow text fails the run on a finding: its script holds the block `SETTINGS_FAILS_RUN`, and the step has neither `continue-on-error` nor an `if:` that could skip it.
 */
function settingsFailsRun(source: string): boolean {
  const settings = stepWithId(stepsOf(parseWorkflow(source), 'deploy'), 'settings');
  return SETTINGS_FAILS_RUN.test(runOf(settings)) && !('continue-on-error' in settings) && !('if' in settings);
}

/** The positions of the stage step ids in a list of steps, in the order they appear. */
function stageIdsInOrder(steps: Array<WorkflowStep>, stages: Array<string>): Array<string> {
  return steps.flatMap((step) => (typeof step.id === 'string' && stages.includes(step.id) ? [step.id] : []));
}

/** The alert step's variable holding the outcome of the step `id`. */
function outcomeVariable(id: string): string {
  return `${id.toUpperCase().replaceAll('-', '_')}_OUTCOME`;
}

/** `source` with the first match of `pattern` replaced; fails when nothing matched, so a mutation is never a no-op. */
function mutate(source: string, pattern: string | RegExp, replacement: string): string {
  const mutated = source.replace(pattern, replacement);
  if (mutated === source) throw new Error(`the mutation found nothing to replace: ${String(pattern)}`);
  return mutated;
}

/** The bodies of the `while` and `for` loops of a script, each from its `; do` line to its matching `done`. */
function loopBodies(script: string): Array<string> {
  const bodies: Array<string> = [];
  const open: Array<Array<string>> = [];
  for (const line of script.split('\n')) {
    for (const body of open) body.push(line);
    if (/^\s*(while|for)\b.*; do\s*$/.test(line)) open.push([line]);
    else if (/^\s*done\b/.test(line) && open.length > 0) bodies.push((open.pop() as Array<string>).join('\n'));
  }
  return bodies;
}

/** The number of a script's line of exactly `name=<digits>`, after indentation, or undefined when it has none. */
function literalNumber(script: string, name: string): number | undefined {
  const match = new RegExp(`^[ \\t]*${name}=([0-9]+)$`, 'm').exec(script);
  return match ? Number(match[1]) : undefined;
}

/**
 * The violations of the rule `rollout-poll` by the script of the stable step.
 *
 * The step reads the rollout in a loop, sleeping `interval` seconds between reads, for at most `polls` reads, both set on lines of their own. The limit `polls × interval` is at least 600 s, longer than ECS's circuit breaker takes to fail a rollout of one desired task, and at most half the job's `timeout-minutes`, so that the rest of the job keeps the other half.
 *
 * @param script - The stable step's script.
 * @param timeoutMinutes - The deploy job's `timeout-minutes`.
 * @returns One message per violation, each beginning `rollout-poll: `; empty when the step holds the rule.
 */
function rolloutPollViolations(script: string, timeoutMinutes: number): Array<string> {
  const violations: Array<string> = [];
  const polls = literalNumber(script, 'polls');
  const interval = literalNumber(script, 'interval');
  if (polls === undefined) violations.push('rollout-poll: no line polls=<digits>');
  else if (polls < 2) violations.push(`rollout-poll: polls=${polls} reads the rollout once`);
  if (interval === undefined) violations.push('rollout-poll: no line interval=<digits>');
  else if (interval < 1) violations.push(`rollout-poll: interval=${interval} reads back to back`);
  if (polls !== undefined && interval !== undefined) {
    const limit = polls * interval;
    if (limit < 600) violations.push(`rollout-poll: the limit of ${limit} s is below 600 s`);
    if (limit > timeoutMinutes * 30)
      violations.push(`rollout-poll: the limit of ${limit} s is above half the job's ${timeoutMinutes} minutes`);
  }
  const reading = loopBodies(script).filter((body) => body.includes('aws ecs describe-services'));
  if (reading.length === 0) violations.push('rollout-poll: no aws ecs describe-services inside a while or for loop');
  else if (!reading.some((body) => body.includes('sleep "$interval"')))
    violations.push('rollout-poll: no sleep "$interval" inside the loop that reads the service');
  return violations;
}

describe('deploy.yml and the shared rules', () => {
  it('finds no violation of the shared rules', () => {
    expect(sharedViolations(doc, text)).toEqual([]);
  });
});

describe('the triggers and the concurrency of deploy.yml', () => {
  const on = doc.on as Record<string, unknown>;

  it('runs on a push to any deploy branch and to deploy-evidence branches but the destroy branches, and on a dispatch', () => {
    expect((on.push as Record<string, unknown>).branches).toEqual([
      'deploy/*',
      'deploy-evidence/**',
      '!deploy-evidence/destroy-*'
    ]);
    expect('workflow_dispatch' in on).toBe(true);
    expect(Object.keys(on).sort()).toEqual(['push', 'workflow_dispatch']);
  });

  it('has no pull-request trigger, no main trigger and no branches-ignore', () => {
    expect('pull_request' in on).toBe(false);
    expect('pull_request_target' in on).toBe(false);
    expect('branches-ignore' in (on.push as Record<string, unknown>)).toBe(false);
    expect((on.push as Record<string, unknown>).branches).not.toContain('main');
  });

  it('shares the aws-pipeline group with the destroy workflow and never cancels a running deploy', () => {
    expect(doc.concurrency).toEqual({ group: 'aws-pipeline', 'cancel-in-progress': false });
  });
});

describe('the resolve job of deploy.yml', () => {
  const resolveJob = jobOf(doc, 'resolve');
  const steps = jobSteps(resolveJob);
  const step = stepWithId(steps, 'resolve');

  it('is the first job, with exactly contents: read, no environment and no id-token', () => {
    expect(workflowJobs(doc)[0][0]).toBe('resolve');
    expect(resolveJob.permissions).toEqual({ contents: 'read' });
    expect('environment' in resolveJob).toBe(false);
    expect('needs' in resolveJob).toBe(false);
  });

  it('checks out without persisted credentials and runs the resolver in deploy mode with the repository id and the ref', () => {
    expect(String(steps[0].uses)).toMatch(/^actions\/checkout@[0-9a-f]{40}$/);
    expect(steps[0].with).toEqual({ 'persist-credentials': false });
    expect(envOf(step)).toEqual({
      REPOSITORY_ID: '${{ github.repository_id }}',
      REF_NAME: '${{ github.ref_name }}'
    });
    expect(runOf(step).replace(/\\\n\s*/g, '')).toContain(
      'infra/scripts/resolve-deployment.sh --mode deploy --repository-id "$REPOSITORY_ID" --ref "$REF_NAME" --github-output "$GITHUB_OUTPUT" || resolve_exit=$?'
    );
  });

  it('maps every output of the resolver to a job output', () => {
    expect(resolveJob.outputs).toEqual(
      Object.fromEntries(RESOLVE_OUTPUTS.map((name) => [name, `\${{ steps.resolve.outputs.${name} }}`]))
    );
  });

  it('is red when it is given id-token: write', () => {
    const mutated = mutate(
      text,
      /( {2}resolve:\n[\s\S]*? {4}permissions:\n {6}contents: read\n)/,
      '$1      id-token: write\n'
    );
    expect(jobOf(parseWorkflow(mutated), 'resolve').permissions).not.toEqual({ contents: 'read' });
  });
});

describe('the checks job of deploy.yml', () => {
  const checks = jobOf(doc, 'checks');
  const scripts = jobSteps(checks).map(runOf).join('\n');

  it('holds no credential', () => {
    expect(checks.permissions).toEqual({ contents: 'read' });
    expect('environment' in checks).toBe(false);
  });

  it('needs the resolve job', () => {
    expect(checks.needs).toBe('resolve');
  });

  it('formats, validates the resolved AWS root and runs the unit tests of the infrastructure scripts', () => {
    expect(scripts).toContain('terraform fmt -check -recursive');
    expect(scripts).toMatch(/terraform -chdir="\$AWS_ROOT" init\b[^\n]*-lockfile=readonly/);
    expect(scripts).toContain('terraform -chdir="$AWS_ROOT" validate');
    expect(scripts).toContain('yarn test:unit:infra');
    const validate = jobSteps(checks).find((step) => runOf(step).includes('validate'));
    expect(envOf(validate as WorkflowStep)).toEqual({ AWS_ROOT: RESOLVED_AWS_ROOT });
  });
});

describe('the gate of the deploy job', () => {
  const deploy = jobOf(doc, 'deploy');

  it('needs the resolve and checks jobs and runs in the resolved environment, at the resolved domain', () => {
    expect(deploy.needs).toEqual(['resolve', 'checks']);
    expect(deploy.environment).toEqual({
      name: '${{ needs.resolve.outputs.github_environment }}',
      url: 'https://${{ needs.resolve.outputs.domain }}'
    });
  });

  it('runs on the arm runner with a timeout above the longest observed apply', () => {
    expect(deploy['runs-on']).toBe('ubuntu-24.04-arm');
    expect(deploy['timeout-minutes']).toBeGreaterThanOrEqual(50);
  });

  it('holds exactly contents: read and id-token: write', () => {
    expect(deploy.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
  });

  it('is the only job with id-token: write', () => {
    const granted = workflowJobs(doc).filter(
      ([, job]) => (job.permissions as Record<string, unknown> | undefined)?.['id-token'] === 'write'
    );
    expect(granted.map(([id]) => id)).toEqual(['deploy']);
  });

  it('assumes the resolved deploy role, in the resolved account and region only', () => {
    const assumes = jobSteps(deploy).filter(
      (step) => typeof step.uses === 'string' && step.uses.startsWith('aws-actions/configure-aws-credentials@')
    );
    expect(assumes.length).toBeGreaterThanOrEqual(3);
    for (const step of assumes) {
      expect(step.with).toMatchObject({
        'role-to-assume': '${{ needs.resolve.outputs.deploy_role_arn }}',
        'aws-region': '${{ needs.resolve.outputs.aws_region }}',
        'allowed-account-ids': '${{ needs.resolve.outputs.aws_account_id }}'
      });
    }
  });
});

/** The settings check's step id. */
const RESOLVED_SETTINGS = 'resolved-settings';

/** The exact environment of the settings check: the resolved key and role, and the environment's two settings. */
const RESOLVED_SETTINGS_ENV = {
  KEY: '${{ needs.resolve.outputs.key }}',
  RESOLVED_ROLE_ARN: '${{ needs.resolve.outputs.deploy_role_arn }}',
  DEPLOY_ENVIRONMENT: '${{ vars.DEPLOY_ENVIRONMENT }}',
  CONFIGURED_ROLE_ARN: '${{ vars.AWS_DEPLOY_ROLE_ARN }}',
  SUPABASE_ROOT: '${{ needs.resolve.outputs.supabase_root }}',
  DOMAIN: '${{ needs.resolve.outputs.domain }}'
};

/**
 * The violations of the rule `resolved-settings` in a workflow text: the deploy job checks, before its first assume of a role, that DEPLOY_ENVIRONMENT is set and equals the resolved key, that a configured role ARN equals the resolved one and that the resolved Supabase root's public_origin is https://<domain>, ending the step with status 1 on each.
 */
function resolvedSettingsViolations(source: string): Array<string> {
  const steps = stepsOf(parseWorkflow(source), 'deploy');
  const index = steps.findIndex((step) => step.id === RESOLVED_SETTINGS);
  if (index < 0) return ['resolved-settings: the deploy job has no settings check'];
  const violations: Array<string> = [];
  const firstAssume = steps.findIndex(assumesRole);
  if (firstAssume < 0 || index > firstAssume)
    violations.push('resolved-settings: the check runs after a role is assumed');
  const step = steps[index];
  if (JSON.stringify(envOf(step)) !== JSON.stringify(RESOLVED_SETTINGS_ENV)) {
    violations.push(`resolved-settings: the check has the env ${JSON.stringify(envOf(step))}`);
  }
  if ('if' in step || 'continue-on-error' in step) violations.push('resolved-settings: the check can be skipped');
  const script = runOf(step);
  for (const [label, test] of [
    [
      'an unset DEPLOY_ENVIRONMENT',
      /^if \[ -z "\$DEPLOY_ENVIRONMENT" \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*fi$/m
    ],
    [
      'a DEPLOY_ENVIRONMENT other than the key',
      /^if \[ "\$DEPLOY_ENVIRONMENT" != "\$KEY" \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*fi$/m
    ],
    [
      'a configured role other than the resolved one',
      /^if \[ -n "\$CONFIGURED_ROLE_ARN" \] && \[ "\$CONFIGURED_ROLE_ARN" != "\$RESOLVED_ROLE_ARN" \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*fi$/m
    ],
    [
      'a public_origin other than https://<domain>',
      /^origin=\$\(tfvar_value "\$SUPABASE_ROOT\/terraform\.tfvars" public_origin\) \|\| \{\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*\}\n[\s\S]*?^\s*if \[ "\$origin" != "https:\/\/\$DOMAIN" \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*fi$/m
    ]
  ] as const) {
    if (!test.test(script)) violations.push(`resolved-settings: the check does not fail on ${label}`);
  }
  return violations;
}

describe('the settings check of the deploy job', () => {
  it('runs before the first assume of the deploy role and fails on a missing or other environment or role', () => {
    expect(resolvedSettingsViolations(text)).toEqual([]);
  });

  it('is the only step that reads the configured role ARN', () => {
    expect(text.split('vars.AWS_DEPLOY_ROLE_ARN')).toHaveLength(2);
  });

  it.each([
    ['removed', (source: string) => mutate(source, `id: ${RESOLVED_SETTINGS}\n`, 'id: settings-gone\n')],
    [
      'moved after the first assume',
      (source: string) =>
        mutate(
          source,
          /( {6}# The environment's settings[\s\S]*?)( {6}- name: "Assume the deploy role"\n[\s\S]*?allowed-account-ids: [^\n]*\n\n)/,
          '$2$1'
        )
    ],
    [
      'without the key comparison',
      (source: string) => mutate(source, /^ *if \[ "\$DEPLOY_ENVIRONMENT" != "\$KEY" \]; then\n.*\n.*\n *fi\n/m, '')
    ],
    [
      'without the role comparison',
      (source: string) => mutate(source, /^ *if \[ -n "\$CONFIGURED_ROLE_ARN" \].*\n.*\n.*\n *fi\n/m, '')
    ],
    [
      'without the public_origin comparison',
      (source: string) => mutate(source, /^ *if \[ "\$origin" != "https:\/\/\$DOMAIN" \]; then\n.*\n.*\n *fi\n/m, '')
    ],
    [
      'comparing public_origin with a literal origin',
      (source: string) => mutate(source, '"https://$DOMAIN" ]; then', '"https://staging.openvaa.org" ]; then')
    ],
    [
      'with an exit 0 for an unset environment',
      (source: string) => mutate(source, /(it must be \$KEY\."\n *)exit 1/, '$1exit 0')
    ],
    [
      'given continue-on-error',
      (source: string) =>
        mutate(source, `id: ${RESOLVED_SETTINGS}\n`, `id: ${RESOLVED_SETTINGS}\n        continue-on-error: true\n`)
    ]
  ])('is red when the check is %s', (_label, mutation) => {
    expect(resolvedSettingsViolations(mutation(text)).length).toBeGreaterThan(0);
  });
});

describe('the stages of the deploy job', () => {
  const steps = stepsOf(doc, 'deploy');

  it('runs the stage steps in their fixed order, with the alert last', () => {
    expect(stageIdsInOrder(steps, STAGE_ORDER)).toEqual(STAGE_ORDER);
    expect(steps[steps.length - 1].id).toBe('alert');
  });

  it('builds before Yarn installs anything into the checkout, and accepts status 0 and 3', () => {
    const build = steps.indexOf(stepWithId(steps, 'build'));
    expect(build).toBeGreaterThanOrEqual(0);
    expect(build).toBeLessThan(steps.indexOf(stepWithId(steps, 'yarn')));
    expect(build).toBeLessThan(steps.indexOf(stepWithId(steps, 'install')));
    const script = runOf(stepWithId(steps, 'build'));
    expect(script).toContain('infra/scripts/build-push-image.sh --repository-url "$url"');
    expect(script).toContain('build_exit=$?');
    expect(script).toContain('[ "$build_exit" -ne 0 ] && [ "$build_exit" -ne 3 ]');
  });

  it("gives the build step the AWS root and the job's read token for origin, and keeps the checkout without credentials", () => {
    expect(envOf(stepWithId(steps, 'build'))).toEqual({
      AWS_ROOT: RESOLVED_AWS_ROOT,
      ORIGIN_READ_TOKEN: '${{ github.token }}'
    });
    expect(stepWithId(steps, 'checkout').with).toEqual({ 'persist-credentials': false });
  });

  it("names the job's own token in the build step alone", () => {
    expect(jobTokenHolders(text)).toEqual(['deploy/build']);
    expect(text.split('\n').filter((line) => JOB_TOKEN.test(line))).toEqual([
      '          ORIGIN_READ_TOKEN: ${{ github.token }}'
    ]);
  });

  it('plans with the built digest into a file under $RUNNER_TEMP and applies that file', () => {
    const plan = stepWithId(steps, 'plan');
    expect(runOf(plan)).toContain('-var "image_digest=$DIGEST"');
    expect(runOf(plan)).toContain('-out="$RUNNER_TEMP/tfplan"');
    expect(envOf(plan)).toEqual({
      AWS_ROOT: RESOLVED_AWS_ROOT,
      DIGEST: '${{ steps.build.outputs.digest }}',
      TF_VAR_alert_email: '${{ secrets.ALERT_EMAIL }}'
    });
    expect(runOf(stepWithId(steps, 'apply'))).toContain(
      'terraform -chdir="$AWS_ROOT" apply -input=false -no-color "$RUNNER_TEMP/tfplan"'
    );
  });

  it('prints the saved plan with show -no-color to the log and the step summary, and no JSON plan', () => {
    const show = steps.find((step) => runOf(step).includes('show -no-color "$RUNNER_TEMP/tfplan"'));
    expect(show).toBeDefined();
    expect(runOf(show as WorkflowStep)).toContain('>> "$GITHUB_STEP_SUMMARY"');
    expect(steps.indexOf(show as WorkflowStep)).toBeGreaterThan(steps.indexOf(stepWithId(steps, 'plan')));
    expect(text).not.toMatch(/show\s+-json/);
  });

  it('runs Terraform in the resolved AWS root only, bound in the env of every step that names it', () => {
    const roots = [...text.matchAll(/terraform -chdir=(\S+)/g)].map(([, root]) => root);
    expect(roots.length).toBeGreaterThan(0);
    expect(new Set(roots)).toEqual(new Set(['"$AWS_ROOT"']));
    const naming = workflowJobs(doc).flatMap(([, job]) =>
      jobSteps(job).filter((step) => runOf(step).includes('$AWS_ROOT'))
    );
    expect(naming.length).toBeGreaterThan(0);
    for (const step of naming) expect(envOf(step).AWS_ROOT, String(step.name)).toBe(RESOLVED_AWS_ROOT);
  });

  it('reads the tfvars of the resolved roots only, and names no root of infra/envs outside a comment', () => {
    const uncommented = text
      .split('\n')
      .filter((line) => !/^\s*#/.test(line))
      .join('\n');
    expect(uncommented).not.toMatch(/infra\/envs\//);
    expect(runOf(stepWithId(steps, 'build'))).toContain('"$AWS_ROOT/terraform.tfvars"');
    expect(runOf(stepWithId(steps, 'stable'))).toContain('"$AWS_ROOT/terraform.tfvars"');
    expect(runOf(stepWithId(steps, 'link'))).toContain('"$SUPABASE_ROOT/terraform.tfvars"');
    expect(envOf(stepWithId(steps, 'link')).SUPABASE_ROOT).toBe('${{ needs.resolve.outputs.supabase_root }}');
  });

  it('is red when a step names the AWS root without binding it', () => {
    const mutated = mutate(text, /(id: apply\n {8}env:\n) {10}AWS_ROOT: [^\n]*\n/, '$1          OTHER: x\n');
    const apply = stepWithId(stepsOf(parseWorkflow(mutated), 'deploy'), 'apply');
    expect(envOf(apply).AWS_ROOT).toBeUndefined();
  });

  it('assumes the credentials again right before the apply', () => {
    const apply = steps.indexOf(stepWithId(steps, 'apply'));
    const before = steps[apply - 1];
    expect(String(before.uses)).toMatch(/^aws-actions\/configure-aws-credentials@/);
  });

  it('checks that the primary deployment runs the applied task definition, completed, at the floor', () => {
    const script = runOf(stepWithId(steps, 'stable'));
    expect(script).toContain('output -raw task_definition_arn');
    expect(script).toContain('task_floor');
    expect(script).toContain('select(.status == "PRIMARY")');
    expect(script).toContain('[ "$rollout_state" != COMPLETED ]');
    expect(script).toContain('[ "$running" -ge "$floor" ]');
  });

  it("reads the rollout in a loop with a sleep, its limit between 600 s and half the job's timeout", () => {
    const timeout = Number(jobOf(doc, 'deploy')['timeout-minutes']);
    expect(rolloutPollViolations(runOf(stepWithId(steps, 'stable')), timeout)).toEqual([]);
  });

  it('runs the deployed smoke entry for the resolved deployment with the commit, the contestant secrets and the caller limit and nothing privileged', () => {
    const smoke = stepWithId(steps, 'smoke');
    const env = envOf(smoke);
    expect(env).toEqual({
      SMOKE_DEPLOYMENT: '${{ needs.resolve.outputs.key }}',
      SMOKE_EXPECTED_SHA: '${{ github.sha }}',
      SMOKE_CONTESTANT_EMAIL: '${{ secrets.SMOKE_CONTESTANT_EMAIL }}',
      SMOKE_CONTESTANT_PASSWORD: '${{ secrets.SMOKE_CONTESTANT_PASSWORD }}',
      SMOKE_ACCESS_CALLER_MAX: '${{ steps.settings.outputs.access_caller_max }}'
    });
    expect(Object.keys(env).filter((key) => key.startsWith('SUPABASE_') || key.startsWith('PG'))).toEqual([]);
    const script = runOf(smoke);
    expect(script).toContain('yarn test:e2e:deployed --output "$RUNNER_TEMP/smoke-output"');
    expect(script).toContain('smoke_exit=$?');
    expect(script).not.toMatch(/--reporter|PLAYWRIGHT_HTML/);
  });

  it('runs the browser install and the smoke entry only for an entry that sets smoke, and reads the served build again whatever it sets', () => {
    for (const id of ['playwright', 'smoke']) {
      expect(stepWithId(steps, id).if).toBe("needs.resolve.outputs.smoke == 'true'");
    }
    expect('if' in stepWithId(steps, 'served-build')).toBe(false);
  });

  it('has no switch, input or variable that skips the contestant spec', () => {
    expect(text).not.toMatch(/--grep\b|--project(?![-\w])|SMOKE_SKIP|skip-contestant|SKIP_CONTESTANT/i);
    expect('inputs' in ((doc.on as Record<string, unknown>).workflow_dispatch ?? {})).toBe(false);
  });

  it("fails after the smoke run when the resolved domain's /api/health no longer serves the commit", () => {
    const served = stepWithId(steps, 'served-build');
    expect(envOf(served)).toEqual({ DOMAIN: '${{ needs.resolve.outputs.domain }}' });
    const script = runOf(served);
    expect(script).toContain('curl -fsS --max-time 20 -o "$RUNNER_TEMP/health.json" "https://$DOMAIN/api/health"');
    expect(script).toContain('[ "$served" != "$GITHUB_SHA" ]');
  });

  it('removes the plan and the smoke output in a step that always runs, before the alert', () => {
    const cleanup = steps.find((step) => runOf(step).includes('rm -rf'));
    expect(cleanup?.if).toBe('always()');
    const script = runOf(cleanup as WorkflowStep);
    expect(script).toContain('"$RUNNER_TEMP/tfplan"');
    expect(script).toContain('"$RUNNER_TEMP/smoke-output"');
    expect(steps.indexOf(cleanup as WorkflowStep)).toBeLessThan(steps.indexOf(stepWithId(steps, 'alert')));
  });

  it('writes nothing to $GITHUB_ENV but the emptied credentials', () => {
    const writers = steps.filter((step) => runOf(step).includes('GITHUB_ENV'));
    expect(writers.map((step) => step.id)).toEqual([
      'drop-build-credentials',
      'drop-plan-credentials',
      'drop-rollout-credentials'
    ]);
    for (const step of writers) {
      expect(runOf(step).trim()).toBe(
        '{\n  echo "AWS_ACCESS_KEY_ID="\n  echo "AWS_SECRET_ACCESS_KEY="\n  echo "AWS_SESSION_TOKEN="\n} >> "$GITHUB_ENV"'
      );
      expect('env' in step).toBe(false);
    }
  });
});

describe('the migrations and the functions of the deploy job', () => {
  const steps = stepsOf(doc, 'deploy');
  const link = stepWithId(steps, 'link');
  const migrations = stepWithId(steps, 'migrations');
  const functions = stepWithId(steps, 'functions');

  it('installs postgresql-client with apt before the migrations', () => {
    const install = steps.findIndex((step) =>
      runOf(step).includes('sudo apt-get install -y --no-install-recommends postgresql-client')
    );
    expect(install).toBeGreaterThanOrEqual(0);
    expect(install).toBeLessThan(steps.indexOf(migrations));
  });

  it('links a work directory under $RUNNER_TEMP to the project ref of the Supabase root', () => {
    const script = runOf(link);
    expect(script).toContain('"$SUPABASE_ROOT/terraform.tfvars"');
    expect(script).toContain('^[a-z]{20}$');
    expect(script).toContain('workdir="$RUNNER_TEMP/supabase-linked/$ref"');
    expect(script).toContain('for p in config.toml migrations functions; do');
    expect(script).toContain('node_modules/.bin/supabase link --project-ref "$ref" --workdir "$workdir"');
    expect(script).toContain('apps/supabase/supabase/.temp/project-ref');
    expect(steps.indexOf(link)).toBeLessThan(steps.indexOf(migrations));
  });

  it('never links apps/supabase, never passes it as a work directory and never calls supabase db push', () => {
    expect(text).not.toMatch(/--workdir\s+"?(\$GITHUB_WORKSPACE\/)?apps\/supabase/);
    expect(text).not.toMatch(/supabase\s+db\s+push/);
  });

  it('pushes the migrations through push-migrations.sh with the confirmed ref, over the session pooler verifying the server', () => {
    const script = runOf(migrations);
    expect(script).toMatch(
      /^ *infra\/scripts\/push-migrations\.sh --ref "\$REF" --workdir "\$WORKDIR" --confirmed-ref "\$REF" \\\n +--deployment "\$DEPLOYMENT_KEY" --log-dir "\$RUNNER_TEMP\/push-migrations" \|\| push_exit=\$\?$/m
    );
    expect(script).toContain('export PGUSER="postgres.$REF"');
    expect(script).toContain('push_exit=$?');
    expect(envOf(migrations)).toEqual(MIGRATIONS_ENV);
    expect(migrationsEnvHolds(text)).toBe(true);
    expect(text).not.toContain('6543');
  });

  it('verifies the server in both database steps against one committed root, with verify-full as the only TLS mode', () => {
    expect(rootCaPathHolds(text)).toBe(true);
    expect(text.match(/^ *PGSSLMODE: .*$/gm)?.map((line) => line.trim())).toEqual([
      'PGSSLMODE: verify-full',
      'PGSSLMODE: verify-full'
    ]);
    expect(text).not.toMatch(/\bsslmode=|\bsslrootcert=|PGCHANNELBINDING/);
  });

  it('checks the deployment settings with psql over the session pooler verifying the server within two minutes, after the migrations and before the functions', () => {
    const settings = stepWithId(steps, 'settings');
    expect(existsSync(join(REPO_ROOT, 'infra', 'scripts', 'check-deployment-settings.sql'))).toBe(true);
    expect(steps.indexOf(settings)).toBe(steps.indexOf(migrations) + 1);
    expect(steps.indexOf(settings)).toBeLessThan(steps.indexOf(functions));
    expect(settingsEnvHolds(text)).toBe(true);
    expect(settingsTimeoutHolds(text)).toBe(true);
    const script = runOf(settings);
    for (const line of [
      'export PGUSER="postgres.$REF"',
      'unset PGHOSTADDR PGSERVICE',
      'settings_exit=0',
      'psql -X -f infra/scripts/check-deployment-settings.sql > "$RUNNER_TEMP/settings.txt" || settings_exit=$?'
    ]) {
      expect(script).toContain(line);
    }
    expect(settingsFailsRun(text)).toBe(true);
  });

  it('hands the smoke run the per-caller limit the settings check read from the database, and fails when none was printed', () => {
    const script = runOf(stepWithId(steps, 'settings'));
    expect(script).toContain('echo "access_caller_max=$limit" >> "$GITHUB_OUTPUT"');
    expect(script).toMatch(/if \[ -z "\$limit" \]; then\n.*::error::.*\n *exit 1\n/);
    expect(envOf(stepWithId(steps, 'smoke')).SMOKE_ACCESS_CALLER_MAX).toBe(
      '${{ steps.settings.outputs.access_caller_max }}'
    );
    expect(text).not.toContain('vars.SMOKE_ACCESS_CALLER_MAX');
  });

  it("deploys the functions from the linked work directory and reads them back with the conformance probe's two function checks", () => {
    const script = runOf(functions);
    expect(script).toContain(
      'node_modules/.bin/supabase functions deploy --project-ref "$REF" --workdir "$WORKDIR" --yes --agent no'
    );
    expect(script).toContain(
      'node infra/scripts/probe-hosted.mjs --root "$SUPABASE_ROOT" --check functions.deployed --check functions.verify-jwt || probe_exit=$?'
    );
    expect(script).toMatch(/if \[ "\$probe_exit" -ne 0 \]; then\n.*::error::.*\n *exit 1\n/);
    expect(script).not.toContain('api.supabase.com');
    expect(envOf(functions)).toEqual({
      REF: '${{ steps.link.outputs.ref }}',
      WORKDIR: '${{ steps.link.outputs.workdir }}',
      SUPABASE_ROOT: '${{ needs.resolve.outputs.supabase_root }}',
      SUPABASE_ACCESS_TOKEN: '${{ secrets.SUPABASE_ACCESS_TOKEN }}'
    });
  });

  it('gives the Supabase and database secrets to the link, migrations, settings and functions steps only, through env', () => {
    const holders = steps.flatMap((step) =>
      Object.values(envOf(step)).some((value) =>
        /secrets\.(SUPABASE_ACCESS_TOKEN|SUPABASE_DB_PASSWORD)\b/.test(String(value))
      )
        ? [String(step.id)]
        : []
    );
    expect(holders).toEqual(['link', 'migrations', 'settings', 'functions']);
    const mentions = text
      .split('\n')
      .filter((line) => /secrets\.(SUPABASE_ACCESS_TOKEN|SUPABASE_DB_PASSWORD)\b/.test(line));
    expect(mentions.every((line) => /^ {10}[A-Z_]+: \$\{\{ secrets\./.test(line))).toBe(true);
    expect(mentions).toHaveLength(7);
    expect('env' in jobOf(doc, 'deploy')).toBe(false);
    expect('env' in doc).toBe(false);
  });

  it('removes the work directory and the push logs in the cleanup step', () => {
    const cleanup = steps.find((step) => runOf(step).includes('rm -rf'));
    const script = runOf(cleanup as WorkflowStep);
    expect(script).toContain('"$RUNNER_TEMP/supabase-linked"');
    expect(script).toContain('"$RUNNER_TEMP/push-migrations"');
  });
});

/** The names of the credentials the assume action exports into the job's environment. */
const CREDENTIAL_NAMES = ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN'];

/** Whether a step assumes the deploy role with the credentials action. */
function assumesRole(step: WorkflowStep): boolean {
  return typeof step.uses === 'string' && step.uses.startsWith('aws-actions/configure-aws-credentials@');
}

/** Whether a step empties the three credentials in the job's environment. */
function dropsCredentials(step: WorkflowStep): boolean {
  const script = runOf(step);
  return script.includes('>> "$GITHUB_ENV"') && CREDENTIAL_NAMES.every((name) => script.includes(`echo "${name}="`));
}

/** The ids of the steps of a job that run with the role's credentials in their environment. */
function idsHoldingCredentials(steps: Array<WorkflowStep>): Set<string> {
  const holding = new Set<string>();
  let held = false;
  for (const step of steps) {
    if (held && typeof step.id === 'string') holding.add(step.id);
    if (assumesRole(step)) held = true;
    if (dropsCredentials(step)) held = false;
  }
  return holding;
}

describe('the credentials of the deploy job', () => {
  /** The steps that run code the job did not write: tool, package and browser installs and the Supabase CLI. */
  const WITHOUT = [
    'node',
    'yarn',
    'yarn-cache-restore',
    'install',
    'yarn-cache-save',
    'psql',
    'terraform',
    'link',
    'migrations',
    'settings',
    'functions',
    'playwright',
    'smoke'
  ];
  /** The steps that call AWS. */
  const WITH = ['build', 'init', 'plan', 'apply', 'stable', 'alert'];

  it('holds the role only in the steps that call AWS', () => {
    const holding = idsHoldingCredentials(stepsOf(doc, 'deploy'));
    for (const id of WITHOUT) expect(holding.has(id), `step ${id} runs with the role's credentials`).toBe(false);
    for (const id of WITH) expect(holding.has(id), `step ${id} runs without the role's credentials`).toBe(true);
  });

  it('is red when the credentials are not dropped after the build', () => {
    const steps = stepsOf(doc, 'deploy').filter((step) => step.id !== 'drop-build-credentials');
    expect(idsHoldingCredentials(steps).has('yarn')).toBe(true);
  });
});

/** The ids of the Yarn steps of a job, in the order they run, one after another, right after the Node setup. */
const YARN_STEPS = ['node', 'yarn', 'yarn-cache-restore', 'install', 'yarn-cache-save'];

/** The jobs of deploy.yml that install the dependencies. */
const INSTALLING_JOBS = ['checks', 'deploy'];

/** The cache action's restore and save, as `uses:` prefixes. */
const CACHE_RESTORE = 'actions/cache/restore@';
const CACHE_SAVE = 'actions/cache/save@';

/**
 * The violations of the rule `yarn-install` by the job `jobId` of a workflow text.
 *
 * The job sets up Node, enables Yarn through Corepack, retrying the version fetch, and writes Yarn's cache folder as a step output; restores the cache with the cache action, at the path of that output and under a key naming the runner's OS and architecture and the hash of `yarn.lock` and `.yarnrc.yml`; installs with `yarn install --immutable`, up to three attempts with growing sleeps between them, reading each status in an `||` list and ending the step with an error line after the last; and saves the cache with the same action, at the same commit, path and key, only when the restore had no exact hit and the install succeeded. The five steps run one after another, and no other action installs packages.
 *
 * @param source - A workflow text.
 * @param jobId - The job's id.
 * @returns One message per violation, each beginning `yarn-install: `; empty when the job holds the rule.
 */
function yarnInstallViolations(source: string, jobId: string): Array<string> {
  const steps = stepsOf(parseWorkflow(source), jobId);
  const violations: Array<string> = [];
  function report(message: string): void {
    violations.push(`yarn-install: ${jobId} ${message}`);
  }
  const ids = YARN_STEPS.map((id) => steps.findIndex((step) => step.id === id));
  if (ids.some((index) => index < 0)) {
    report(`lacks a step of ${YARN_STEPS.join(', ')}`);
    return violations;
  }
  if (ids.some((index, position) => position > 0 && index !== ids[position - 1] + 1))
    report(`does not run ${YARN_STEPS.join(', ')} one after another`);
  const [, yarn, restore, install, save] = ids.map((index) => steps[index]);
  if (steps.some((step) => typeof step.uses === 'string' && /setup-yarn/.test(step.uses)))
    report('uses a Yarn setup action');

  const enable = runOf(yarn);
  if (!enable.includes('corepack enable || enable_exit=$?')) report('does not enable Corepack reading its status');
  if (!/for attempt in 1 2 3; do\n[\s\S]*?version=\$\(yarn --version\) \|\| version_exit=\$\?/.test(enable))
    report('does not retry the Yarn version fetch three times');
  if (!enable.includes('echo "cache_folder=$folder" >> "$GITHUB_OUTPUT"')) report('writes no cache folder output');

  const restoreUses = String(restore.uses ?? '');
  const saveUses = String(save.uses ?? '');
  if (!restoreUses.startsWith(CACHE_RESTORE)) report(`restores with ${restoreUses}`);
  if (!saveUses.startsWith(CACHE_SAVE)) report(`saves with ${saveUses}`);
  if (restoreUses.slice(CACHE_RESTORE.length) !== saveUses.slice(CACHE_SAVE.length))
    report('restores and saves at different commits');
  const restoreWith = (restore.with ?? {}) as Record<string, unknown>;
  const saveWith = (save.with ?? {}) as Record<string, unknown>;
  if (restoreWith.path !== '${{ steps.yarn.outputs.cache_folder }}')
    report('restores another path than the cache folder');
  if (saveWith.path !== restoreWith.path || saveWith.key !== restoreWith.key)
    report('saves another path or key than it restores');
  const key = String(restoreWith.key ?? '');
  for (const part of ['${{ runner.os }}', '${{ runner.arch }}', "hashFiles('yarn.lock', '.yarnrc.yml')"]) {
    if (!key.includes(part)) report(`keys the cache without ${part}`);
  }
  if (save.if !== "steps.yarn-cache-restore.outputs.cache-hit != 'true' && steps.install.outcome == 'success'")
    report(`saves under the condition ${JSON.stringify(save.if)}`);

  const installScript = runOf(install);
  const attempts = loopBodies(installScript).find((body) => body.includes('yarn install --immutable'));
  if (!/^\s*for attempt in 1 2 3; do$/m.test(attempts ?? ''))
    report('does not install inside a loop of three attempts');
  if (
    !(attempts ?? '').includes(
      'yarn install --immutable > "$RUNNER_TEMP/yarn-install-$attempt.log" 2>&1 || install_exit=$?'
    )
  )
    report("does not read each attempt's status in an || list into its own log");
  if (!(attempts ?? '').includes('sleep $((attempt * 15))')) report('does not wait between attempts');
  if (!/if \[ "\$install_exit" -ne 0 \]; then\n\s+echo "::error::[^\n]*"\n\s+exit 1\n\s*fi/.test(installScript))
    report('does not end with an error line after the last failed attempt');
  return violations;
}

describe('the Yarn install of deploy.yml', () => {
  it.each(INSTALLING_JOBS)('installs in the %s job from a restored cache, retrying a failed install', (jobId) => {
    expect(yarnInstallViolations(text, jobId)).toEqual([]);
  });

  it('pins the cache action by the full commit SHA of a release tag, with the tag in a comment', () => {
    const lines = text.split('\n').filter((line) => /uses: actions\/cache\/(restore|save)@/.test(line));
    expect(lines).toHaveLength(2 * INSTALLING_JOBS.length);
    for (const line of lines) expect(line).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
    expect(new Set(lines.map((line) => line.replace(/.*@/, '')))).toHaveProperty('size', 1);
  });

  it('runs every Yarn step of the deploy job after the build credentials are dropped and before the next assume', () => {
    const steps = stepsOf(doc, 'deploy');
    const drop = steps.indexOf(stepWithId(steps, 'drop-build-credentials'));
    const nextAssume = steps.findIndex((step, index) => index > drop && assumesRole(step));
    for (const id of YARN_STEPS) {
      const index = steps.indexOf(stepWithId(steps, id));
      expect(index, id).toBeGreaterThan(drop);
      expect(index, id).toBeLessThan(nextAssume);
    }
  });

  it.each(
    INSTALLING_JOBS.flatMap(
      (jobId) =>
        [
          [
            jobId,
            'without the retry',
            (source: string) =>
              mutateInJob(
                source,
                jobId,
                /for attempt in 1 2 3; do\n(\s+)install_exit=0\n/,
                'for attempt in 1; do\n$1install_exit=0\n'
              )
          ],
          [
            jobId,
            'with a cache key lacking the architecture',
            (source: string) => mutateInJob(source, jobId, /-\$\{\{ runner\.arch \}\}/g, '')
          ],
          [
            jobId,
            'with the save at another path',
            (source: string) =>
              mutateInJob(
                source,
                jobId,
                /(id: yarn-cache-save\n[\s\S]*?path: )\$\{\{ steps\.yarn\.outputs\.cache_folder \}\}/,
                '$1~/.yarn/berry/cache'
              )
          ],
          [
            jobId,
            'with the install status read on the next line',
            (source: string) =>
              mutateInJob(source, jobId, '2>&1 || install_exit=$?\n', '2>&1\n            install_exit=$?\n')
          ],
          [
            jobId,
            'with the Yarn setup action back',
            (source: string) =>
              mutateInJob(
                source,
                jobId,
                /( {6}- name: "Restore the Yarn cache"\n)/,
                '      - name: "Setup Yarn"\n        uses: threeal/setup-yarn-action@ec8c075e62bc497968de40011c2b766f5e8f1ac5 # v2.0.0\n\n$1'
              )
          ]
        ] as Array<[string, string, (source: string) => string]>
    )
  )('is red for the %s job %s', (jobId, _label, mutation) => {
    expect(yarnInstallViolations(text, jobId)).toEqual([]);
    expect(yarnInstallViolations(mutation(text), jobId).length).toBeGreaterThan(0);
  });

  it('is red when a Yarn step of the deploy job runs with the credentials', () => {
    const steps = stepsOf(doc, 'deploy').filter((step) => step.id !== 'drop-build-credentials');
    for (const id of ['yarn', 'yarn-cache-restore', 'install', 'yarn-cache-save']) {
      expect(idsHoldingCredentials(steps).has(id), id).toBe(true);
    }
  });
});

/**
 * `source` with `pattern` replaced inside the block of the job `jobId` only, every match when `pattern` is global; fails when nothing in that block matched.
 */
function mutateInJob(source: string, jobId: string, pattern: string | RegExp, replacement: string): string {
  const start = source.indexOf(`\n  ${jobId}:\n`);
  if (start < 0) throw new Error(`deploy.yml has no job ${jobId}`);
  const next = source.slice(start + 1).search(/\n {2}[a-z][\w-]*:\n/);
  const end = next < 0 ? source.length : start + 1 + next;
  return source.slice(0, start) + mutate(source.slice(start, end), pattern, replacement) + source.slice(end);
}

/**
 * The violations of the rule `alert-target` in a workflow text: the alert publishes once, to the resolved topic, with a subject and a message that name the resolved key and no literal deployment.
 */
function alertViolations(source: string): Array<string> {
  const alert = stepWithId(stepsOf(parseWorkflow(source), 'deploy'), 'alert');
  const env = envOf(alert);
  const script = runOf(alert);
  const violations: Array<string> = [];
  if (env.TOPIC_ARN !== '${{ needs.resolve.outputs.topic_arn }}')
    violations.push('alert-target: TOPIC_ARN is not the resolved topic');
  if (env.DEPLOYMENT_KEY !== '${{ needs.resolve.outputs.key }}')
    violations.push('alert-target: DEPLOYMENT_KEY is not the resolved key');
  if (script.match(/^\s*aws sns publish /gm)?.length !== 1) violations.push('alert-target: not one aws sns publish');
  if (!script.includes('--topic-arn "$TOPIC_ARN"')) violations.push('alert-target: the topic is not $TOPIC_ARN');
  if (!script.includes('--subject "openvaa $DEPLOYMENT_KEY deploy failed at $stage"'))
    violations.push('alert-target: the subject does not name $DEPLOYMENT_KEY and the stage');
  if (!/printf 'The %s deploy failed at %s\.\\n[^']*' \\\n\s+"\$DEPLOYMENT_KEY" "\$stage" /.test(script))
    violations.push('alert-target: the message does not name $DEPLOYMENT_KEY and the stage');
  if (/staging|arn:aws:sns:/.test(script))
    violations.push('alert-target: the script names a literal deployment or topic');
  return violations;
}

describe('the alert of the deploy job', () => {
  const steps = stepsOf(doc, 'deploy');
  const alert = stepWithId(steps, 'alert');
  const script = runOf(alert);

  it('runs on a failure or a cancel, after assuming the deploy role again under the same condition', () => {
    expect(alert.if).toBe('failure() || cancelled()');
    const before = steps[steps.indexOf(alert) - 1];
    expect(String(before.uses)).toMatch(/^aws-actions\/configure-aws-credentials@/);
    expect(before.if).toBe('failure() || cancelled()');
  });

  it('derives the stage from the outcomes of the stage steps', () => {
    const env = envOf(alert);
    expect(env.JOB_STATUS).toBe('${{ job.status }}');
    for (const id of STAGE_ORDER.filter((stage) => stage !== 'alert')) {
      expect(Object.values(env)).toContain(`\${{ steps.${id}.outcome }}`);
    }
    expect(script).toContain('"rollout:$APPLY_OUTCOME"');
    expect(script).toContain('"smoke:$SERVED_BUILD_OUTCOME"');
    expect(script).toContain('stage=unknown');
    expect(script).toContain('stage=cancelled');
  });

  /** The stage the alert names for a failure of the step `id`, or undefined when it names none. */
  function stageOf(id: string): string | undefined {
    return new RegExp(`"([a-z]+):\\$${outcomeVariable(id)}"`).exec(script)?.[1];
  }

  it('names a stage for every step before it, so that no failed step falls through to another stage', () => {
    const env = envOf(alert);
    const before = steps.slice(0, steps.indexOf(alert) - 1);
    for (const [index, step] of before.entries()) {
      expect(typeof step.id, `step ${index + 1} (${String(step.name)}) has no id`).toBe('string');
      const id = String(step.id);
      expect(env[outcomeVariable(id)], `the alert reads no outcome of step ${id}`).toBe(`\${{ steps.${id}.outcome }}`);
      expect(stageOf(id), `the alert maps no stage to step ${id}`).toBeDefined();
    }
  });

  it('names the stage of each step by what it follows, not by the first stage', () => {
    expect(stageOf('checkout')).toBe('setup');
    expect(stageOf('resolved-settings')).toBe('setup');
    expect(stageOf('credentials')).toBe('setup');
    expect(stageOf('init')).toBe('plan');
    expect(stageOf('show')).toBe('plan');
    expect(stageOf('psql')).toBe('plan');
    expect(stageOf('drop-plan-credentials')).toBe('migrations');
    expect(stageOf('settings')).toBe('settings');
    expect(stageOf('reassume')).toBe('rollout');
    expect(stageOf('playwright')).toBe('smoke');
  });

  it("publishes one message naming the deployment, the stage, the commit, the trigger and the run to the deployment's topic", () => {
    expect(alertViolations(text)).toEqual([]);
    for (const name of [
      '$GITHUB_SHA',
      '$GITHUB_EVENT_NAME',
      '$GITHUB_REF_NAME',
      '$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID'
    ]) {
      expect(script).toContain(name);
    }
  });

  it('holds no secret in its environment', () => {
    expect(Object.values(envOf(alert)).filter((value) => String(value).includes('secrets.'))).toEqual([]);
  });

  it.each([
    [
      'a literal topic',
      (source: string) =>
        mutate(
          source,
          '--topic-arn "$TOPIC_ARN"',
          '--topic-arn arn:aws:sns:eu-north-1:471112560111:openvaa-staging-frontend-deployments'
        )
    ],
    [
      'a literal staging in the subject',
      (source: string) =>
        mutate(source, '--subject "openvaa $DEPLOYMENT_KEY deploy', '--subject "openvaa staging deploy')
    ],
    [
      'a literal staging in the message',
      (source: string) => mutate(source, "'The %s deploy failed", "'The staging deploy failed")
    ],
    [
      'the topic read from another output',
      (source: string) =>
        mutate(source, 'TOPIC_ARN: ${{ needs.resolve.outputs.topic_arn }}', 'TOPIC_ARN: ${{ vars.TOPIC_ARN }}')
    ]
  ])('is red with %s', (_label, mutation) => {
    expect(alertViolations(mutation(text)).length).toBeGreaterThan(0);
  });
});

/** The text of a workflow with its comment lines removed. */
function uncommentedText(source: string): string {
  return source
    .split('\n')
    .filter((line) => !/^\s*#/.test(line))
    .join('\n');
}

describe('the deployment deploy.yml names', () => {
  it('names staging in comments only', () => {
    expect(uncommentedText(text)).not.toMatch(/staging/);
  });

  it.each([
    [
      'a step named for staging',
      (source: string) => mutate(source, '"Initialise the AWS root"', '"Initialise the staging AWS root"')
    ],
    [
      'a literal URL',
      (source: string) => mutate(source, '"https://$DOMAIN/api/health"', 'https://staging.openvaa.org/api/health')
    ],
    [
      'the workflow named for staging',
      (source: string) => mutate(source, /^name: "Deploy"$/m, 'name: "Deploy staging"')
    ]
  ])('is red with %s', (_label, mutation) => {
    expect(uncommentedText(mutation(text))).toMatch(/staging/);
  });
});

describe('the deploy-specific guards are red on a faulty copy', () => {
  /** The settings check's `::error::` line and the `exit 1` after it; group 1 is the error line, group 2 the indentation of `exit 1`. */
  const SETTINGS_EXIT_LINE = /(echo "::error::check-deployment-settings\.sql exited \$settings_exit\."\n)( *)exit 1\n/;

  /** Whether the stage order of a workflow text is the fixed one. */
  function orderHolds(source: string): boolean {
    const steps = stepsOf(parseWorkflow(source), 'deploy');
    return JSON.stringify(stageIdsInOrder(steps, STAGE_ORDER)) === JSON.stringify(STAGE_ORDER);
  }

  it('sees the apply moved before the plan', () => {
    const swapped = mutate(mutate(text, 'id: plan\n', 'id: apply-swap\n'), 'id: apply\n', 'id: plan\n').replace(
      'id: apply-swap\n',
      'id: apply\n'
    );
    expect(orderHolds(text)).toBe(true);
    expect(orderHolds(swapped)).toBe(false);
  });

  it('sees the settings check removed', () => {
    const removed = mutate(text, 'id: settings\n', 'id: settings-removed\n');
    expect(orderHolds(text)).toBe(true);
    expect(orderHolds(removed)).toBe(false);
  });

  it('sees the settings check moved after the apply', () => {
    const swapped = mutate(
      mutate(mutate(text, 'id: settings\n', 'id: settings-swap\n'), 'id: apply\n', 'id: settings\n'),
      'id: settings-swap\n',
      'id: apply\n'
    );
    expect(orderHolds(text)).toBe(true);
    expect(orderHolds(swapped)).toBe(false);
  });

  it.each([
    ['its exit 1 dropped', (source: string) => mutate(source, SETTINGS_EXIT_LINE, '$1')],
    ['its exit 1 turned into exit 0', (source: string) => mutate(source, SETTINGS_EXIT_LINE, '$1$2exit 0\n')],
    [
      'its failure block removed',
      (source: string) => mutate(source, /^ *if \[ "\$settings_exit" -ne 0 \]; then\n.*\n.*\n *fi\n/m, '')
    ],
    [
      'continue-on-error added to it',
      (source: string) => mutate(source, 'id: settings\n', 'id: settings\n        continue-on-error: true\n')
    ],
    [
      'an if: added to it',
      (source: string) =>
        mutate(source, 'id: settings\n', "id: settings\n        if: ${{ vars.SKIP_SETTINGS != 'true' }}\n")
    ]
  ])('sees the settings check unable to fail the run, with %s', (_label, mutation) => {
    expect(settingsFailsRun(text)).toBe(true);
    expect(settingsFailsRun(mutation(text))).toBe(false);
  });

  it('sees the TLS requirement dropped from the settings check', () => {
    const mutated = mutate(text, /(id: settings\n[\s\S]*?) {10}PGSSLMODE: verify-full\n/, '$1');
    expect(settingsEnvHolds(text)).toBe(true);
    expect(settingsEnvHolds(mutated)).toBe(false);
  });

  /** The line of the step `id`'s environment that begins `key: `, as a pattern whose group 1 is everything before it. */
  function envLineOf(id: string, key: string): RegExp {
    return new RegExp(`(id: ${id}\\n[\\s\\S]*?) {10}${key}: [^\\n]*\\n`);
  }

  /** `source` with the line `key: ` of the step `id`'s environment set to `line`, or dropped when `line` is empty; fails when the line is absent or unchanged. */
  function mutateEnvLine(source: string, id: string, key: string, line: string): string {
    const match = envLineOf(id, key).exec(source);
    if (!match) throw new Error(`the mutation found no ${key} line in the step ${id}`);
    const replaced = line === '' ? match[1] : `${match[1]}          ${key}: ${line}\n`;
    const mutated = source.slice(0, match.index) + replaced + source.slice(match.index + match[0].length);
    if (mutated === source) throw new Error(`the mutation left the ${key} line of the step ${id} unchanged`);
    return mutated;
  }

  const ENV_HOLDS: Record<string, (source: string) => boolean> = {
    migrations: migrationsEnvHolds,
    settings: settingsEnvHolds
  };

  it.each(
    DATABASE_STEPS.flatMap(
      (id) =>
        [
          [id, 'its TLS mode turned back to require', 'PGSSLMODE', 'require', [ENV_HOLDS[id]]],
          [id, 'its PGSSLROOTCERT dropped', 'PGSSLROOTCERT', '', [ENV_HOLDS[id], rootCaPathHolds]],
          [
            id,
            'its root pointed at a file that does not exist',
            'PGSSLROOTCERT',
            `${WORKSPACE_PREFIX}infra/certs/missing.crt`,
            [ENV_HOLDS[id], rootCaPathHolds]
          ]
        ] as Array<[string, string, string, string, Array<(source: string) => boolean>]>
    )
  )('sees the %s step no longer verify the server, with %s', (id, _label, key, line, guards) => {
    const mutated = mutateEnvLine(text, id, key, line);
    for (const guard of guards) {
      expect(guard(text)).toBe(true);
      expect(guard(mutated)).toBe(false);
    }
  });

  it('sees both database steps pointed at one root that does not exist', () => {
    const missing = `${WORKSPACE_PREFIX}infra/certs/missing.crt`;
    const mutated = DATABASE_STEPS.reduce((source, id) => mutateEnvLine(source, id, 'PGSSLROOTCERT', missing), text);
    expect(existsSync(join(REPO_ROOT, 'infra', 'certs', 'missing.crt'))).toBe(false);
    expect(rootCaPathHolds(text)).toBe(true);
    expect(rootCaPathHolds(mutated)).toBe(false);
  });

  it('sees the time limit dropped from the settings check', () => {
    const mutated = mutate(text, /(id: settings\n[\s\S]*?) {8}timeout-minutes: 2\n/, '$1');
    expect(settingsTimeoutHolds(text)).toBe(true);
    expect(settingsTimeoutHolds(mutated)).toBe(false);
  });

  it('sees the access token given to the settings check', () => {
    const mutated = mutate(
      text,
      'id: settings\n        env:\n',
      'id: settings\n        env:\n          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}\n'
    );
    expect(settingsEnvHolds(text)).toBe(true);
    expect(settingsEnvHolds(mutated)).toBe(false);
  });

  it('sees a secret added to the smoke step', () => {
    const mutated = mutate(
      text,
      '          SMOKE_EXPECTED_SHA: ${{ github.sha }}\n',
      '          SMOKE_EXPECTED_SHA: ${{ github.sha }}\n          PGPASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}\n'
    );
    const env = envOf(stepWithId(stepsOf(parseWorkflow(mutated), 'deploy'), 'smoke'));
    expect(Object.keys(env).filter((key) => key.startsWith('SUPABASE_') || key.startsWith('PG'))).toEqual([
      'PGPASSWORD'
    ]);
  });

  /** The `rollout-poll` violations of the stable step of a workflow text. */
  function rolloutPoll(source: string): Array<string> {
    const parsed = parseWorkflow(source);
    const script = runOf(stepWithId(stepsOf(parsed, 'deploy'), 'stable'));
    return rolloutPollViolations(script, Number(jobOf(parsed, 'deploy')['timeout-minutes']));
  }

  it('sees the stable step read the rollout once', () => {
    expect(rolloutPoll(mutate(text, /^( *)polls=60$/m, '$1polls=1'))).toContain(
      'rollout-poll: polls=1 reads the rollout once'
    );
  });

  it('sees the stable step read the rollout back to back, with no sleep', () => {
    expect(rolloutPoll(mutate(text, /^ *sleep "\$interval"\n/m, ''))).toContain(
      'rollout-poll: no sleep "$interval" inside the loop that reads the service'
    );
  });

  it("sees a limit above half the job's timeout", () => {
    expect(rolloutPoll(mutate(text, /^( *)polls=60$/m, '$1polls=200'))).toContain(
      "rollout-poll: the limit of 3000 s is above half the job's 60 minutes"
    );
  });

  it("sees the job's own token given to the plan step", () => {
    const mutated = mutate(text, /(id: plan\n {8}env:\n)/, '$1          GH_TOKEN: ${{ github.token }}\n');
    expect(jobTokenHolders(mutated)).toEqual(['deploy/build', 'deploy/plan']);
  });

  it('sees a pull-request trigger', () => {
    const mutated = mutate(text, /^ {2}workflow_dispatch:$/m, '  workflow_dispatch:\n  pull_request:');
    expect('pull_request' in (parseWorkflow(mutated).on as Record<string, unknown>)).toBe(true);
  });
});
