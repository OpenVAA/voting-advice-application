/**
 * The rotation script, run against stand-ins of every tool it calls.
 *
 * Each case puts executable stubs of `aws`, `terraform`, `curl`, `psql` and `gh` first on the child's `PATH`. The stubs keep a small state in files (the value each store holds, the plans left to answer) and record every call, so no account, project or network is reached. `jq` and `openssl` are the real ones.
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'rotate-secret.sh');

const OLD = 'old-secret-value-in-use';
const TYPED = 'typed-secret-value-do-not-print';

const STUB_AWS = `#!/usr/bin/env bash
printf 'aws %s\\n' "$*" >> "$STATE/calls"
case "$1 $2" in
  "ssm put-parameter") cat > "$STATE/parameter" ;;
  "ssm get-parameter") cat "$STATE/parameter" ;;
  "ssm describe-parameters") printf '%b' "$STUB_PARAMETERS" ;;
  "ecs update-service") [ -z "\${STUB_ROLLOUT_FAILS:-}" ] || { echo "An error occurred (stub)" >&2; exit 254; }; echo service ;;
  "ecs wait") ;;
  "ecs describe-services") echo "arn:aws:ecs:eu-north-1:000000000000:task-definition/frontend:7" ;;
  "ecs describe-task-definition") echo "host/repo@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" ;;
  *) exit 1 ;;
esac
`;

/** Answers each `show -json` with the next line of `$STATE/plans`, a JSON document; `apply` puts what the last plan carried into force. */
const STUB_TERRAFORM = `#!/usr/bin/env bash
printf 'terraform %s\\n' "$*" >> "$STATE/calls"
shift
case "$1" in
  plan)
    printf '%s' "\${TF_VAR_identity_callback_server_secret:-}" > "$STATE/pending-function-secret"
    printf '%s' "\${TF_VAR_smtp_password:-}" > "$STATE/planned-smtp-password"
    ;;
  show)
    head -n 1 "$STATE/plans"
    sed -i.bak 1d "$STATE/plans"
    ;;
  apply)
    [ -z "\${STUB_APPLY_FAILS:-}" ] || exit 1
    [ ! -s "$STATE/pending-function-secret" ] || cp "$STATE/pending-function-secret" "$STATE/function-secret"
    ;;
  output)
    case "$3" in
      smtp_username) printf 'AKIANEWKEYID' ;;
      smtp_password) printf 'new-smtp-password-do-not-print' ;;
    esac
    ;;
esac
`;

/** The health check, the identity-callback function and the Management API, told apart by the address. */
const STUB_CURL = `#!/usr/bin/env bash
out=/dev/null; method=GET; body=""; config=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -X) method="$2"; shift 2 ;;
    --data-binary) body="$2"; shift 2 ;;
    -K) config="$(cat)"; shift 2 ;;
    -m | -w | -H) shift 2 ;;
    -sS) shift ;;
    *) url="$1"; shift ;;
  esac
done
printf 'curl %s %s\\n' "$method" "$url" >> "$STATE/calls"
sent="\${config#*: }"; sent="\${sent%\\"}"; sent="\${sent#Bearer }"
case "$url" in
  */api/health)
    code="$(head -n 1 "$STATE/health" 2> /dev/null)"
    [ "$(wc -l < "$STATE/health")" -le 1 ] || sed -i.bak 1d "$STATE/health"
    printf '%s' "\${code:-200}"
    ;;
  */identity-callback)
    if [ "$sent" = "$(cat "$STATE/function-secret")" ]; then
      echo '{"result":"bad_request"}' > "$out"; printf 400
    else
      echo '{"result":"refused"}' > "$out"; printf 401
    fi
    ;;
  */database/password)
    jq -j .password "\${body#@}" > "$STATE/database-password"; printf 200
    ;;
  */v1/projects/*)
    if grep -qxF "$sent" "$STATE/tokens"; then printf 200; else printf 401; fi
    ;;
  *) printf 000 ;;
esac
`;

const STUB_PSQL = `#!/usr/bin/env bash
printf 'psql %s\\n' "$PGUSER@$PGHOST" >> "$STATE/calls"
[ "$PGPASSWORD" = "$(cat "$STATE/database-password")" ] || { echo "password authentication failed" >&2; exit 2; }
echo 1
`;

/** Setting the access token's secret also revokes the old token, which a person does by hand at that point of the procedure. */
const STUB_GH = `#!/usr/bin/env bash
printf 'gh %s\\n' "$*" >> "$STATE/calls"
cat > "$STATE/github-$3"
[ "$3" != SUPABASE_ACCESS_TOKEN ] || cp "$STATE/github-$3" "$STATE/tokens"
`;

/** A saved plan's JSON with the given changes, each `[address, ...actions]`. */
function plan(...changes: Array<[string, ...Array<string>]>): string {
  return JSON.stringify({
    resource_changes: [
      { address: 'module.x.unchanged.thing', change: { actions: ['no-op'] } },
      ...changes.map(([address, ...actions]) => ({ address, change: { actions } }))
    ]
  });
}

const FUNCTION_SECRETS: [string, string] = ['module.supabase.supabase_edge_function_secrets.this', 'update'];

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  calls: Array<string>;
  log: string;
  state: string;
}

const dirs: Array<string> = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function run(
  args: Array<string>,
  {
    plans = [],
    input = '',
    env = {},
    health,
    tokens = [OLD]
  }: {
    plans?: Array<string>;
    input?: string;
    env?: Record<string, string>;
    health?: Array<number>;
    tokens?: Array<string>;
  } = {}
): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'rotate-secret-test-'));
  dirs.push(dir);
  const bin = join(dir, 'bin');
  const state = join(dir, 'state');
  mkdirSync(bin);
  mkdirSync(state);
  for (const [name, source] of Object.entries({
    aws: STUB_AWS,
    terraform: STUB_TERRAFORM,
    curl: STUB_CURL,
    psql: STUB_PSQL,
    gh: STUB_GH
  })) {
    writeFileSync(join(bin, name), source);
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(join(state, 'calls'), '');
  writeFileSync(join(state, 'plans'), plans.map((line) => `${line}\n`).join(''));
  writeFileSync(join(state, 'parameter'), OLD);
  writeFileSync(join(state, 'function-secret'), OLD);
  writeFileSync(join(state, 'database-password'), OLD);
  writeFileSync(join(state, 'tokens'), tokens.map((token) => `${token}\n`).join(''));
  writeFileSync(join(state, 'health'), (health ?? [200]).map((code) => `${code}\n`).join(''));
  const log = join(dir, 'rotation.log');
  const result = spawnSync('bash', [SCRIPT, ...args, ...(args.length ? ['--log', log] : [])], {
    encoding: 'utf8',
    input,
    env: {
      PATH: `${bin}:${process.env.PATH ?? ''}`,
      HOME: dir,
      TMPDIR: dir,
      STATE: state,
      ROTATE_SETTLE_SECONDS: '1',
      ROTATE_RETRY_SECONDS: '0',
      ...env
    },
    timeout: 60_000
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    calls: readFileSync(join(state, 'calls'), 'utf8').split('\n').filter(Boolean),
    log: existsSync(log) ? readFileSync(log, 'utf8') : '',
    state
  };
}

/** The lines of a run's standard output, as a list. */
function lines(stdout: string): Array<string> {
  return stdout.split('\n').filter(Boolean);
}

const SERVICE = ['--cluster', 'c', '--service', 's', '--health-url', 'https://vaa.example/api/health'];
const FRONTEND = ['--parameter-path', '/openvaa/staging/frontend', ...SERVICE];

describe('rotate-secret.sh, its arguments', () => {
  it.each([
    [[], 'no procedure was named'],
    [['everything'], 'unknown procedure'],
    [['parameter', '--name', 'PUBLIC_SUPABASE_PUBLISHABLE_KEY'], 'parameter needs --parameter-path'],
    [['parameter', ...FRONTEND, '--name', 'DATABASE_URL'], 'not DATABASE_URL'],
    [['parameter', '--health-url', 'http://vaa.example/api/health'], 'https address'],
    [['status', '--max-age-days', 'soon'], 'whole number']
  ])('refuses %j as a usage error and calls nothing', (args, message) => {
    const { status, stderr, calls } = run(args);
    expect(status).toBe(2);
    expect(stderr).toContain(message);
    expect(calls).toEqual([]);
  });

  it('prints its header for --help', () => {
    const { status, stdout } = run(['--help']);
    expect(status).toBe(0);
    expect(stdout).toContain('rotate-secret.sh -- Rotate one secret of a deployment');
  });
});

describe('rotate-secret.sh parameter', () => {
  const ARGS = ['parameter', ...FRONTEND, '--name', 'ANALYTICS_POSTHOG_KEY'];

  it('writes the typed value, starts new tasks and reads the health check, and shows the value nowhere', () => {
    const { status, stdout, stderr, calls, log, state } = run(ARGS, { input: `${TYPED}\n` });
    expect(lines(stdout)).toEqual([
      'procedure=parameter',
      expect.stringMatching(/^started=/),
      'health=200',
      'put_parameter=ANALYTICS_POSTHOG_KEY',
      'rollout=stable',
      'health=200',
      expect.stringMatching(/^ended=/),
      'rotation=parameter-complete'
    ]);
    expect(status).toBe(0);
    expect(readFileSync(join(state, 'parameter'), 'utf8')).toBe(TYPED);
    expect(log).toBe(stdout);
    for (const text of [stdout, stderr, log, calls.join('\n')]) expect(text).not.toContain(TYPED);
    expect(calls.find((call) => call.startsWith('aws ssm put-parameter'))).toContain(
      '--name /openvaa/staging/frontend/ANALYTICS_POSTHOG_KEY --type SecureString --value file:///dev/stdin --overwrite'
    );
  });

  it('changes nothing when the deployment is not healthy to begin with', () => {
    const { status, stdout, calls } = run(ARGS, { input: `${TYPED}\n`, health: [503] });
    expect(status).toBe(1);
    expect(stdout).toContain('failed=health');
    expect(calls.some((call) => call.startsWith('aws'))).toBe(false);
  });

  it('stops at a rollout that cannot be started', () => {
    const { status, stdout } = run(ARGS, { input: `${TYPED}\n`, env: { STUB_ROLLOUT_FAILS: '1' } });
    expect(status).toBe(1);
    expect(lines(stdout).at(-1)).toBe('failed=rollout');
  });
});

describe('rotate-secret.sh identity-callback', () => {
  const ARGS = [
    'identity-callback',
    ...FRONTEND,
    '--supabase-root',
    'infra/envs/staging/supabase',
    '--project-ref',
    'abcdefgh'
  ];

  it('sets a new value on both sides and checks that the function takes it and refuses the old one', () => {
    const { status, stdout, stderr, calls, log, state } = run(ARGS, { plans: [plan(FUNCTION_SECRETS), plan()] });
    expect(lines(stdout).slice(2, -2)).toEqual([
      'health=200',
      'old-value-in-use=400 bad_request',
      'plan=1-changes-as-named',
      'put_parameter=IDENTITY_CALLBACK_SERVER_SECRET',
      'apply=done',
      'rollout=stable',
      'new-value=400 bad_request',
      'old-value=401 refused',
      'second-plan=no-changes',
      'health=200',
      expect.stringMatching(/^next=/)
    ]);
    expect(status).toBe(0);
    const made = readFileSync(join(state, 'parameter'), 'utf8');
    expect(made).toMatch(/^[0-9a-f]{64}$/);
    expect(readFileSync(join(state, 'function-secret'), 'utf8')).toBe(made);
    for (const text of [stdout, stderr, log, calls.join('\n')]) {
      expect(text).not.toContain(made);
      expect(text).not.toContain(OLD);
    }
  });

  it('writes nothing when the plan changes something the procedure does not name', () => {
    const { status, stdout, stderr, calls, state } = run(ARGS, {
      plans: [plan(FUNCTION_SECRETS, ['module.supabase.supabase_settings.auth', 'update'])]
    });
    expect(status).toBe(1);
    expect(lines(stdout).at(-1)).toBe('failed=plan');
    expect(stderr).toContain('module.supabase.supabase_settings.auth update');
    expect(readFileSync(join(state, 'parameter'), 'utf8')).toBe(OLD);
    expect(calls.some((call) => / apply /.test(call) || call.includes('put-parameter'))).toBe(false);
  });

  it('writes nothing when the plan would replace the function secrets rather than update them', () => {
    const { status, calls } = run(ARGS, {
      plans: [plan(['module.supabase.supabase_edge_function_secrets.this', 'delete', 'create'])]
    });
    expect(status).toBe(1);
    expect(calls.some((call) => call.includes('put-parameter'))).toBe(false);
  });
});

describe('rotate-secret.sh origin-header', () => {
  const ARGS = ['origin-header', ...SERVICE, '--aws-root', 'infra/envs/staging/aws'];
  const NAMED: Array<[string, ...Array<string>]> = [
    ['module.frontend.random_password.origin_verify', 'delete', 'create'],
    ['module.frontend.aws_lb_listener_rule.from_cloudfront', 'update'],
    ['module.frontend.aws_cloudfront_distribution.this', 'update']
  ];

  it('applies a plan of exactly the three changes and reports the window', () => {
    const { status, stdout, calls } = run(ARGS, { plans: [plan(...NAMED), plan()] });
    expect(status).toBe(0);
    expect(stdout).toContain('plan=3-changes-as-named');
    expect(stdout).toContain('window_403_seconds=0');
    expect(stdout).toContain('answers_5xx_or_none=0');
    expect(stdout).toContain('second-plan=no-changes');
    expect(calls.find((call) => call.includes(' plan '))).toContain(
      '-var image_digest=sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef -replace=module.frontend.random_password.origin_verify'
    );
  });

  it.each([
    ['lacks the distribution', NAMED.slice(0, 2)],
    ['also changes the service', [...NAMED, ['module.frontend.aws_ecs_service.this', 'update'] as [string, string]]]
  ])('does not apply a plan that %s', (_label, changes) => {
    const { status, stdout, calls } = run(ARGS, { plans: [plan(...changes)] });
    expect(status).toBe(1);
    expect(lines(stdout).at(-1)).toBe('failed=plan');
    expect(calls.some((call) => / apply /.test(call))).toBe(false);
  });
});

describe('rotate-secret.sh database-password', () => {
  function args(out: string): Array<string> {
    return [
      'database-password',
      '--project-ref',
      'abcdefgh',
      '--pooler-host',
      'pooler.example',
      '--github-env',
      'staging',
      '--supabase-root',
      'infra/envs/staging/supabase',
      '--out',
      out
    ];
  }
  const env = { SUPABASE_ACCESS_TOKEN: OLD };

  it('changes the password, proves the old one refused, sets the deploy secret and hands the password over in a private file', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'rotate-secret-out-'));
    dirs.push(outDir);
    const out = join(outDir, 'password');
    const { status, stdout, stderr, calls, log, state } = run(args(out), { plans: [plan()], input: `${OLD}\n`, env });
    expect(lines(stdout).slice(2, -2)).toEqual([
      'old-password-in-use=1',
      `written=${out}`,
      'patch=200',
      'connect_tries=1',
      'new_password=connects',
      'old-password=refused',
      'github_secret=SUPABASE_DB_PASSWORD',
      'plan=no-changes',
      expect.stringMatching(/^next=/)
    ]);
    expect(status).toBe(0);
    const made = readFileSync(out, 'utf8');
    expect(made).toMatch(/^[A-Za-z0-9]{40}$/);
    expect(statSync(out).mode & 0o077).toBe(0);
    expect(readFileSync(join(state, 'database-password'), 'utf8')).toBe(made);
    expect(readFileSync(join(state, 'github-SUPABASE_DB_PASSWORD'), 'utf8')).toBe(made);
    for (const text of [stdout, stderr, log, calls.join('\n')]) expect(text).not.toContain(made);
  });

  it('refuses an --out inside the repository or one that exists', () => {
    expect(run(args(join(HERE, 'password')), { env }).stderr).toContain('inside the repository');
    const outDir = mkdtempSync(join(tmpdir(), 'rotate-secret-out-'));
    dirs.push(outDir);
    writeFileSync(join(outDir, 'password'), 'x');
    const { status, stderr, calls } = run(args(join(outDir, 'password')), { env });
    expect(status).toBe(2);
    expect(stderr).toContain('exists already');
    expect(calls).toEqual([]);
  });

  it('changes nothing when the password typed as the one in use does not connect', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'rotate-secret-out-'));
    dirs.push(outDir);
    const { status, stdout, calls } = run(args(join(outDir, 'password')), { input: 'not-the-password\n', env });
    expect(status).toBe(1);
    expect(lines(stdout).at(-1)).toBe('failed=old-password-in-use');
    expect(calls.some((call) => call.startsWith('curl PATCH'))).toBe(false);
    expect(existsSync(join(outDir, 'password'))).toBe(false);
  });
});

describe('rotate-secret.sh smtp-key', () => {
  const ARGS = [
    'smtp-key',
    '--mail-root',
    'infra/envs/staging/dns-mail',
    '--supabase-root',
    'infra/envs/staging/supabase'
  ];
  const KEY: [string, ...Array<string>] = ['module.mail_ses.aws_iam_access_key.smtp', 'delete', 'create'];

  it('replaces the key and applies the Supabase root with the new credential at once', () => {
    const { status, stdout, stderr, log, state } = run(ARGS, {
      plans: [plan(), plan(KEY), plan(FUNCTION_SECRETS, ['module.supabase.supabase_settings.auth', 'update']), plan()]
    });
    expect(lines(stdout).slice(2, -2)).toEqual([
      'supabase-plan-before=no-changes',
      'mail-plan=1-changes-as-named',
      'apply=done',
      'mail=fails-until-the-next-apply',
      'supabase-plan=2-changes-as-named',
      'apply=done',
      'second-plan=no-changes',
      expect.stringMatching(/^next=/)
    ]);
    expect(status).toBe(0);
    expect(readFileSync(join(state, 'planned-smtp-password'), 'utf8')).toBe('new-smtp-password-do-not-print');
    for (const text of [stdout, stderr, log]) expect(text).not.toContain('new-smtp-password-do-not-print');
  });

  it('replaces no key while the Supabase root has changes of its own waiting', () => {
    const { status, stdout, calls } = run(ARGS, { plans: [plan(FUNCTION_SECRETS)] });
    expect(status).toBe(1);
    expect(lines(stdout).at(-1)).toBe('failed=supabase-plan-before');
    expect(calls.some((call) => / apply /.test(call))).toBe(false);
  });
});

describe('rotate-secret.sh access-token', () => {
  const ARGS = ['access-token', '--project-ref', 'abcdefgh', '--github-env', 'staging'];

  it('checks the new token, sets the deploy secret and proves the old token revoked', () => {
    const { status, stdout, stderr, log, state, calls } = run(ARGS, {
      input: `${TYPED}\n\n`,
      env: { SUPABASE_ACCESS_TOKEN: OLD },
      tokens: [OLD, TYPED]
    });
    expect(status).toBe(0);
    expect(lines(stdout).slice(2, -3)).toEqual([
      'old-token-in-use=200',
      'new-token=200',
      'github_secret=SUPABASE_ACCESS_TOKEN',
      'old-token=401'
    ]);
    expect(lines(stdout).at(-1)).toBe('rotation=access-token-complete');
    expect(readFileSync(join(state, 'github-SUPABASE_ACCESS_TOKEN'), 'utf8')).toBe(TYPED);
    for (const text of [stdout, stderr, log, calls.join('\n')]) expect(text).not.toContain(TYPED);
  });

  it('stops before setting the secret when the new token does not read the project', () => {
    const { status, stdout, stderr, log, state } = run(ARGS, {
      input: `${TYPED}\n\n`,
      env: { SUPABASE_ACCESS_TOKEN: OLD }
    });
    expect(status).toBe(1);
    // The stand-in knows the new token only once the secret is set, as a token nobody created is refused.
    expect(lines(stdout).at(-1)).toBe('failed=new-token');
    expect(lines(log).slice(-2)).toEqual(['failed=new-token', 'rotate-secret.sh: expected 200, read 401']);
    expect(existsSync(join(state, 'github-SUPABASE_ACCESS_TOKEN'))).toBe(false);
    for (const text of [stdout, stderr, log]) expect(text).not.toContain(TYPED);
  });

  it('refuses the token in use given as the new one', () => {
    const { status, stdout } = run(ARGS, { input: `${OLD}\n\n`, env: { SUPABASE_ACCESS_TOKEN: OLD } });
    expect(status).toBe(1);
    expect(lines(stdout).at(-1)).toBe('failed=new-token');
  });
});

describe('rotate-secret.sh status', () => {
  it('names the parameters older than the limit, from either form of time the CLI prints', () => {
    const day = 86_400;
    const now = Math.floor(Date.now() / 1000);
    const iso = new Date((now - 400 * day) * 1000).toISOString();
    const { status, stdout } = run(['status', '--parameter-path', '/openvaa/staging/frontend/'], {
      env: {
        STUB_PARAMETERS: `/openvaa/staging/frontend/OLD_ONE\\t${iso}\\n/openvaa/staging/frontend/NEW_ONE\\t${now - 10 * day - 60}.5\\n`
      }
    });
    expect(lines(stdout).slice(2, -2)).toEqual([
      'overdue=OLD_ONE age_days=400',
      'current=NEW_ONE age_days=10',
      'overdue_count=1'
    ]);
    expect(status).toBe(0);
  });
});
