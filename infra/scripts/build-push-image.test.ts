/**
 * The build-and-push script, run against a throwaway repository: a copy of the script and its libraries committed to a clone whose origin is a bare repository, with `aws`, `docker`, `tar` and `git` on the PATH replaced by stubs. The AWS CLI, docker and git stubs record each call's arguments; `tar` and `git` run the real tools unless a case tells them to fail or to report another HEAD. Every stub also records whether its call received the read token for origin or git configuration from the environment. The child gets a minimal environment, so no credential of the shell that runs the suite reaches it.
 *
 * The cases run in order, each changing the clone the next one sees.
 */

import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const SCRIPT = join(HERE, 'build-push-image.sh');

const ACCOUNT_ID = '471112560111';
const REGION = 'eu-north-1';
const REGISTRY = `${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com`;
const URL = `${REGISTRY}/openvaa-frontend`;
const PASSWORD = 'stub-registry-password-do-not-print-5e81';
const DIGEST = 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const HEX_40 = '0123456789abcdef0123456789abcdef01234567';
const READ_TOKEN = 'stub-origin-token-do-not-print-7c2d';
/** The credential helper the script configures for its `ls-remote` call, as git receives it: the token's variable is named, never expanded. */
const HELPER =
  '!f() { test "$1" = get || return 0; echo username=x-access-token; echo "password=$ORIGIN_READ_TOKEN"; }; f';

function run(...args: Array<string>): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('bash', [SCRIPT, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      HOME: process.env.HOME ?? '',
      TMPDIR: process.env.TMPDIR ?? '/tmp',
      AWS_CONFIG_FILE: '/dev/null',
      AWS_SHARED_CREDENTIALS_FILE: '/dev/null'
    },
    timeout: 60_000
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe('build-push-image.sh arguments', () => {
  it('exits 2 on an unknown flag', () => {
    expect(run('--bogus').status).toBe(2);
  });

  it('exits 2 without a repository URL', () => {
    expect(run('--platform', 'linux/arm64').status).toBe(2);
  });
});

/** Resolves a tool on the PATH of the shell that runs the suite. */
function which(tool: string): string {
  const found = spawnSync('bash', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim();
  if (found === '') throw new Error(`${tool} is not on the PATH`);
  return found;
}

describe('build-push-image.sh against a throwaway repository', () => {
  let root = '';
  let clone = '';
  let state = '';
  let work = '';
  let env: NodeJS.ProcessEnv = {};

  function git(...args: Array<string>): string {
    const result = spawnSync(
      'git',
      [
        '-C',
        clone,
        '-c',
        'user.name=test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...args
      ],
      { encoding: 'utf8', env }
    );
    if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
    return result.stdout.trim();
  }

  function write(path: string, text: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }

  function log(name: 'aws' | 'docker' | 'git' | 'calls'): string {
    return readFileSync(join(state, `${name}.log`), 'utf8');
  }

  /** Runs the clone's copy of the script with `extra` added to its environment and fresh call logs. Standard output is trimmed of its final newline. */
  function deployWith(extra: NodeJS.ProcessEnv): { status: number | null; out: string; err: string } {
    for (const name of ['aws', 'docker', 'git', 'calls']) write(join(state, `${name}.log`), '');
    const result = spawnSync('bash', [join(clone, 'infra/scripts/build-push-image.sh'), '--repository-url', URL], {
      cwd: root,
      encoding: 'utf8',
      env: { ...env, ...extra },
      timeout: 60_000
    });
    return { status: result.status, out: result.stdout.replace(/\n$/, ''), err: result.stderr };
  }

  /** Runs the clone's copy of the script in the suite's environment. */
  function deploy(): { status: number | null; out: string } {
    const { status, out } = deployWith({});
    return { status, out };
  }

  /** The `credential_env=` records of the last run, one `<tool> <subcommand> credential_env=<yes|no|partial>` line per stubbed call. */
  function credentialRecords(): Array<string> {
    return log('calls')
      .split('\n')
      .filter((line) => line !== '');
  }

  beforeAll(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'openvaa-build-push-test-')));
    clone = join(root, 'clone');
    state = join(root, 'state');
    work = join(root, 'tmp');
    const bin = join(root, 'bin');
    for (const dir of [state, work, bin]) mkdirSync(dir);

    // Each stub appends `<tool> <subcommand> credential_env=<yes|no|partial>` to state/calls.log: yes when its call received both the read token and git configuration from the environment, no when it received neither.
    const CREDENTIAL_RECORD = `record() {
  local seen=no
  if [ -n "\${ORIGIN_READ_TOKEN+set}" ] && [ -n "\${GIT_CONFIG_COUNT+set}" ]; then seen=yes
  elif [ -n "\${ORIGIN_READ_TOKEN+set}" ] || [ -n "\${GIT_CONFIG_COUNT+set}" ]; then seen=partial
  fi
  printf '%s credential_env=%s\\n' "$1" "$seen" >> "${state}/calls.log"
}`;

    // describe-images answers from state/describe.<n>, n counting the describe-images calls so far, this one included: a digest answers with it, any other word fails as that error code.
    write(
      join(bin, 'aws'),
      `#!/usr/bin/env bash
${CREDENTIAL_RECORD}
record "aws $1 $2"
printf '%s\\n' "$*" >> "${state}/aws.log"
case "$1 $2" in
  "sts get-caller-identity") cat "${state}/account" ;;
  "ecr describe-images")
    n="$(grep -c 'describe-images' "${state}/aws.log")"
    answer="$(cat "${state}/describe.$n" 2> /dev/null || echo AccessDeniedException)"
    case "$answer" in
      sha256:*) printf '%s\\n' "$answer" ;;
      *) echo "An error occurred ($answer) when calling the DescribeImages operation: stub" >&2; exit 254 ;;
    esac
    ;;
  "ecr get-login-password") printf '%s\\n' "${PASSWORD}" ;;
  *) exit 1 ;;
esac
`
    );
    // A build records the context it was given (its last argument) and what that context holds; it fails when state/build-fails exists.
    write(
      join(bin, 'docker'),
      `#!/usr/bin/env bash
${CREDENTIAL_RECORD}
record "docker $1"
printf '%s\\n' "$*" >> "${state}/docker.log"
case "$1" in
  login)
    [ "$(cat)" != "${PASSWORD}" ] || echo "login-stdin=password" >> "${state}/docker.log"
    ;;
  buildx)
    context="\${!#}" ignored=no tracked=no
    [ ! -e "$context/planted-ignored.txt" ] || ignored=yes
    [ "$(cat "$context/file.txt" 2> /dev/null)" != "three" ] || tracked=yes
    printf 'context=%s\\ncontext-holds-ignored=%s\\ncontext-holds-tracked=%s\\n' "$context" "$ignored" "$tracked" >> "${state}/docker.log"
    [ ! -e "${state}/build-fails" ] || exit 1
    ;;
esac
exit 0
`
    );
    write(
      join(bin, 'tar'),
      `#!/usr/bin/env bash
${CREDENTIAL_RECORD}
record "tar $1"
[ ! -e "${state}/extract-fails" ] || exit 1
exec "${which('tar')}" "$@"
`
    );
    // HEAD as the script reads it is state/head when that file exists, printed without a trailing newline.
    // An ls-remote call also records the git configuration it received from the environment, and asks the real git, through that configuration, for the credential of github.com and of another host. It logs whether the first is the token it received and whether the second exists, never a value.
    write(
      join(bin, 'git'),
      `#!/usr/bin/env bash
${CREDENTIAL_RECORD}
# Prints the password the configured helpers give for https://<host>, or nothing.
fill() {
  local out line password=""
  out="$(printf 'protocol=https\\nhost=%s\\n\\n' "$1" | GIT_TERMINAL_PROMPT=0 "${which('git')}" credential fill 2> /dev/null)" || out=""
  while IFS= read -r line; do
    case "$line" in password=*) password="\${line#password=}" ;; esac
  done <<< "$out"
  printf '%s' "$password"
}
sub="$1"
[ "$1" != -C ] || sub="$3"
record "git $sub"
printf '%s\\n' "$*" >> "${state}/git.log"
if [ "$sub" = ls-remote ]; then
  for ((i = 0; i < \${GIT_CONFIG_COUNT:-0}; i++)); do
    key="GIT_CONFIG_KEY_$i" value="GIT_CONFIG_VALUE_$i"
    printf '%s=%s\\n%s=%s\\n' "$key" "\${!key-}" "$value" "\${!value-}" >> "${state}/git.log"
  done
  if [ -n "\${GIT_CONFIG_COUNT:-}" ]; then
    password="$(fill github.com)"
    if [ -n "$password" ] && [ "$password" = "\${ORIGIN_READ_TOKEN-}" ]; then
      echo "credential_fill=match" >> "${state}/git.log"
    else
      echo "credential_fill=mismatch" >> "${state}/git.log"
    fi
    if [ -z "$(fill example.invalid)" ]; then
      echo "credential_other_host=none" >> "${state}/git.log"
    else
      echo "credential_other_host=offered" >> "${state}/git.log"
    fi
  fi
fi
if [ -e "${state}/head" ] && [ "$*" = "-C ${clone} rev-parse --verify --quiet HEAD" ]; then
  cat "${state}/head"
  exit 0
fi
exec "${which('git')}" "$@"
`
    );
    for (const tool of ['aws', 'docker', 'tar', 'git']) chmodSync(join(bin, tool), 0o755);

    env = {
      PATH: [bin, process.env.PATH ?? ''].join(delimiter),
      HOME: root,
      TMPDIR: work,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      AWS_CONFIG_FILE: '/dev/null',
      AWS_SHARED_CREDENTIALS_FILE: '/dev/null'
    };

    spawnSync('git', ['init', '-q', '--bare', join(root, 'origin.git')], { env });
    spawnSync('git', ['clone', '-q', join(root, 'origin.git'), clone], { env });
    for (const file of ['infra/scripts/build-push-image.sh', 'scripts/lib/cli.sh', 'scripts/lib/aws.sh']) {
      mkdirSync(dirname(join(clone, file)), { recursive: true });
      copyFileSync(join(REPO_ROOT, file), join(clone, file));
    }
    write(join(clone, 'file.txt'), 'one\n');
    git('add', '.');
    git('commit', '-q', '-m', 'one');
    git('push', '-q', 'origin', 'HEAD:refs/heads/main');
    write(join(state, 'account'), '000000000000\n');
  });

  afterAll(() => {
    if (root !== '') rmSync(root, { recursive: true, force: true });
  });

  it('refuses a HEAD that is not 40 lower-case hexadecimal characters, as a whole string', () => {
    try {
      for (const head of [
        HEX_40.toUpperCase(),
        HEX_40.slice(0, 39),
        `${HEX_40}${HEX_40.slice(0, 24)}`,
        `${HEX_40}\n `
      ]) {
        write(join(state, 'head'), head);
        expect(deploy()).toEqual({ status: 1, out: 'refused=not-a-commit-id' });
        expect(log('aws')).toBe('');
      }
    } finally {
      rmSync(join(state, 'head'));
    }
  });

  it('refuses a tree with an untracked file before any AWS call', () => {
    write(join(clone, 'untracked.txt'), 'two\n');
    expect(deploy()).toEqual({ status: 1, out: 'refused=dirty-tree' });
    expect(log('aws')).toBe('');
    rmSync(join(clone, 'untracked.txt'));
  });

  it('refuses a tree with a modified file', () => {
    write(join(clone, 'file.txt'), 'changed\n');
    expect(deploy()).toEqual({ status: 1, out: 'refused=dirty-tree' });
    git('checkout', '-q', '--', 'file.txt');
  });

  it('refuses a commit that origin does not hold, before any AWS call', () => {
    write(join(clone, 'file.txt'), 'three\n');
    git('commit', '-q', '-am', 'three');
    expect(deploy()).toEqual({ status: 1, out: 'refused=head-not-pushed' });
    expect(log('aws')).toBe('');
  });

  it('refuses a pushed commit whose tree holds .planning/, before any AWS call', () => {
    write(join(clone, '.planning/PLAN.md'), 'plan\n');
    git('add', '.planning/PLAN.md');
    git('commit', '-q', '-m', 'planning');
    git('push', '-q', 'origin', 'HEAD:refs/heads/main');
    expect(deploy()).toEqual({ status: 1, out: 'refused=planning-in-tree' });
    expect(log('aws')).toBe('');
  });

  it('refuses a caller in another account, stops at the caller and names only the expected account', () => {
    git('rm', '-q', '-r', '.planning');
    git('commit', '-q', '-m', 'no planning');
    write(join(clone, '.gitignore'), 'planted-ignored.txt\n');
    git('add', '.gitignore');
    git('commit', '-q', '-m', 'ignore');
    git('push', '-q', 'origin', 'HEAD:refs/heads/main');
    // Ignored, so the tree is still clean and every check passes with it in the working tree.
    write(join(clone, 'planted-ignored.txt'), 'local secret\n');

    const { status, out } = deploy();
    expect({ status, out }).toEqual({ status: 1, out: `refused=account expected_account=${ACCOUNT_ID}` });
    expect(out).not.toContain('000000000000');
    expect(log('aws')).toBe('sts get-caller-identity --query Account --output text\n');
    expect(log('docker')).toBe('');
  });

  it('exits 3 with the digest and builds nothing when the registry already holds the commit', () => {
    write(join(state, 'account'), `${ACCOUNT_ID}\n`);
    write(join(state, 'describe.1'), `${DIGEST}\n`);
    expect(deploy()).toEqual({ status: 3, out: `tag_exists=yes image_digest=${DIGEST}` });
    expect(log('docker')).toBe('');
    expect(log('aws')).toContain(`--image-ids imageTag=${git('rev-parse', 'HEAD')} `);
  });

  it('fails without docker when the registry cannot be read', () => {
    write(join(state, 'describe.1'), 'AccessDeniedException\n');
    expect(deploy()).toEqual({ status: 1, out: 'failed=describe-images' });
    expect(log('docker')).toBe('');
  });

  it('pushes nothing and signs out when the build fails', () => {
    write(join(state, 'describe.1'), 'ImageNotFoundException\n');
    write(join(state, 'describe.2'), `${DIGEST}\n`);
    write(join(state, 'build-fails'), '');
    expect(deploy()).toEqual({ status: 1, out: 'failed=build' });
    expect(log('docker')).not.toContain('push ');
    expect(log('docker')).toContain(`logout ${REGISTRY}`);
    rmSync(join(state, 'build-fails'));
  });

  it('builds and pushes nothing when the commit cannot be extracted into a context', () => {
    write(join(state, 'extract-fails'), '');
    expect(deploy()).toEqual({ status: 1, out: 'failed=context' });
    expect(log('docker')).not.toContain('buildx ');
    expect(log('docker')).not.toContain('push ');
    rmSync(join(state, 'extract-fails'));
  });

  it('builds the commit from a copy of its tree, pushes it and prints the tag and digest', () => {
    const sha = git('rev-parse', 'HEAD');
    const { status, out } = deploy();
    const aws = log('aws');
    const docker = log('docker');
    expect(status).toBe(0);
    expect(out).toBe(`image_tag=${sha}\nimage_digest=${DIGEST}`);

    expect(docker).toContain('login-stdin=password');
    expect(`${aws}\n${docker}`).not.toContain(PASSWORD);
    expect(out).not.toContain(PASSWORD);

    expect(docker).toContain('buildx build --platform linux/arm64 --target production ');
    expect(docker).toContain(`--build-arg BUILD_SHA=${sha} `);
    expect(docker).toContain(' --provenance=false ');
    expect(docker).toContain(' --sbom=false ');
    expect(docker).toContain(`-t ${URL}:${sha} --load /`);

    const context = /^context=(.*)$/m.exec(docker)?.[1] ?? '';
    expect(context).toMatch(new RegExp(`^${work}/openvaa-build-push\\.[^/]+/context$`));
    expect(`${context}/`.startsWith(`${clone}/`)).toBe(false);
    expect(docker).toContain('context-holds-ignored=no');
    expect(docker).toContain('context-holds-tracked=yes');
    expect(docker).toContain(`-f ${context}/apps/frontend/Dockerfile `);

    expect(docker).toContain(`push ${URL}:${sha}`);
    expect(docker).toContain(`logout ${REGISTRY}`);
  });

  it('reads origin with no credential configuration when ORIGIN_READ_TOKEN is not set', () => {
    expect(deploy().status).toBe(0);
    const records = credentialRecords();
    expect(records).toContain('git ls-remote credential_env=no');
    expect(records.every((line) => line.endsWith(' credential_env=no'))).toBe(true);
    expect(log('git')).not.toContain('GIT_CONFIG_');
    expect(log('git')).not.toContain('credential_fill=');
  });

  it('hands ORIGIN_READ_TOKEN to the ls-remote call alone, through the helper, and prints it nowhere', () => {
    const sha = git('rev-parse', 'HEAD');
    const { status, out, err } = deployWith({ ORIGIN_READ_TOKEN: READ_TOKEN });
    expect(status).toBe(0);
    expect(out).toBe(`image_tag=${sha}\nimage_digest=${DIGEST}`);

    for (const text of [log('git'), log('aws'), log('docker'), log('calls'), out, err]) {
      expect(text).not.toContain(READ_TOKEN);
    }
    expect(log('git')).not.toMatch(/(^| )-c /m);

    const records = credentialRecords();
    expect(records.filter((line) => line.endsWith(' credential_env=yes'))).toEqual([
      'git ls-remote credential_env=yes'
    ]);
    expect(
      records
        .filter((line) => !line.endsWith(' credential_env=yes'))
        .every((line) => line.endsWith(' credential_env=no'))
    ).toBe(true);
    for (const call of [
      'git status',
      'git archive',
      'aws sts',
      'aws ecr',
      'docker login',
      'docker buildx',
      'docker push',
      'tar -x'
    ])
      expect(
        records.some((line) => line.startsWith(`${call} `)),
        call
      ).toBe(true);

    const helper = log('git');
    expect(helper).toContain('GIT_CONFIG_KEY_0=credential.helper\nGIT_CONFIG_VALUE_0=\n');
    expect(helper).toContain(`GIT_CONFIG_KEY_1=credential.https://github.com.helper\nGIT_CONFIG_VALUE_1=${HELPER}\n`);
    expect(helper).not.toContain('GIT_CONFIG_KEY_2=');
    expect(helper).toContain('credential_fill=match');
    expect(helper).toContain('credential_other_host=none');
  });

  it('fails with failed=ls-remote and prints the token nowhere when origin cannot be read with it', () => {
    const origin = join(root, 'origin.git');
    renameSync(origin, `${origin}.moved`);
    try {
      const { status, out, err } = deployWith({ ORIGIN_READ_TOKEN: READ_TOKEN });
      expect({ status, out }).toEqual({ status: 1, out: 'failed=ls-remote' });
      for (const text of [log('git'), log('aws'), log('docker'), log('calls'), out, err]) {
        expect(text).not.toContain(READ_TOKEN);
      }
      expect(log('aws')).toBe('');
    } finally {
      renameSync(`${origin}.moved`, origin);
    }
  });
});
