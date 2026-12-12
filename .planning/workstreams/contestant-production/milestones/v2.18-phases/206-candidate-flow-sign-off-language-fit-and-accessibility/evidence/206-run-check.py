#!/usr/bin/env python3
"""Check one E2E run that an evidence file names, without rerunning it.

Usage:
  python3 206-run-check.py <evidence.md> <label> --green|--red [--project <name>=<count> ...]

The evidence file names the run in a line of its own: `run-dir <label>: <run-dir>`.
A relative run directory is read from the repository root.

When the run directory holds no `summary.json`, the checker generates it with
`node tests/scripts/e2e-evidence.mjs <run-dir>`; a non-zero exit of that command is a failure.

Checks, one printed line each:
  every mode: the evidence line and the run directory exist, `summary.json` exists (after generation),
              no `VOID-host-suspend.txt`, `summary.void` unset, `wrapper-exit` agrees with `summary.wrapperExit`
  --green:    wrapperExit 0; counts.failed, flaky, skipped, didNotRun 0; passed == total;
              per --project: byProject[name].total == count and .passed == count
  --red:      wrapperExit non-zero; counts.failed >= 1; didNotRun 0;
              per --project: byProject[name].total == count
Exit 0 when every check passes, 1 otherwise, 2 on a usage error.
"""

import json
import os
import re
import subprocess
import sys


def repo_root() -> str:
    try:
        out = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True, check=True)
        return out.stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return os.getcwd()


def usage(message: str) -> None:
    print(f'206-run-check: {message}', file=sys.stderr)
    print(__doc__.split('\n\n')[1], file=sys.stderr)
    sys.exit(2)


def parse_args(argv):
    if len(argv) < 3:
        usage('expected <evidence.md> <label> --green|--red')
    evidence, label = argv[0], argv[1]
    mode = None
    projects = []
    rest = argv[2:]
    i = 0
    while i < len(rest):
        arg = rest[i]
        if arg in ('--green', '--red'):
            if mode is not None:
                usage('give exactly one of --green and --red')
            mode = arg[2:]
        elif arg == '--project':
            if i + 1 >= len(rest):
                usage('--project needs <name>=<count>')
            match = re.fullmatch(r'([^=]+)=(\d+)', rest[i + 1])
            if not match:
                usage(f'--project {rest[i + 1]!r} is not <name>=<count>')
            projects.append((match.group(1), int(match.group(2))))
            i += 1
        else:
            usage(f'unexpected argument {arg!r}')
        i += 1
    if mode is None:
        usage('give one of --green and --red')
    return evidence, label, mode, projects


def main(argv) -> int:
    evidence, label, mode, projects = parse_args(argv)
    root = repo_root()
    results = []

    def check(ok: bool, what: str) -> bool:
        results.append(ok)
        print(f"{'ok  ' if ok else 'FAIL'} {what}")
        return ok

    if not check(os.path.isfile(evidence), f'evidence file {evidence} exists'):
        return 1
    with open(evidence, encoding='utf-8') as handle:
        lines = [m.group(1).strip() for m in (re.match(rf'^run-dir {re.escape(label)}: (.+)$', l) for l in handle) if m]
    if not check(len(lines) == 1, f'evidence names run-dir {label} exactly once (found {len(lines)})'):
        return 1
    run_dir = lines[0].strip('`')
    full = run_dir if os.path.isabs(run_dir) else os.path.join(root, run_dir)
    if not check(os.path.isdir(full), f'run directory {run_dir} exists'):
        return 1

    summary_path = os.path.join(full, 'summary.json')
    if not os.path.isfile(summary_path):
        generated = subprocess.run(['node', 'tests/scripts/e2e-evidence.mjs', full], cwd=root, capture_output=True, text=True)
        if not check(generated.returncode == 0, f'e2e-evidence.mjs generated summary.json (exit {generated.returncode})'):
            sys.stdout.write(generated.stdout + generated.stderr)
            return 1
    if not check(os.path.isfile(summary_path), 'summary.json exists'):
        return 1
    with open(summary_path, encoding='utf-8') as handle:
        summary = json.load(handle)

    check(not os.path.exists(os.path.join(full, 'VOID-host-suspend.txt')), 'no VOID-host-suspend.txt')
    check(not summary.get('void'), f"summary.void unset ({summary.get('void')!r})")

    wrapper_exit = summary.get('wrapperExit')
    exit_file = os.path.join(full, 'wrapper-exit')
    file_exit = None
    if os.path.isfile(exit_file):
        with open(exit_file, encoding='utf-8') as handle:
            text = handle.read().strip()
        file_exit = int(text) if re.fullmatch(r'-?\d+', text) else text
    check(file_exit is not None and file_exit == wrapper_exit, f'wrapper-exit file ({file_exit!r}) agrees with summary.wrapperExit ({wrapper_exit!r})')

    counts = summary.get('counts') or {}
    by_project = summary.get('byProject') or {}
    if mode == 'green':
        check(wrapper_exit == 0, f'wrapperExit 0 ({wrapper_exit!r})')
        for key in ('failed', 'flaky', 'skipped', 'didNotRun'):
            check(counts.get(key) == 0, f'counts.{key} 0 ({counts.get(key)!r})')
        check(counts.get('total', 0) > 0 and counts.get('passed') == counts.get('total'),
              f"counts.passed == counts.total ({counts.get('passed')!r} of {counts.get('total')!r})")
        for name, count in projects:
            project = by_project.get(name) or {}
            check(project.get('total') == count, f"byProject[{name}].total == {count} ({project.get('total')!r})")
            check(project.get('passed') == count, f"byProject[{name}].passed == {count} ({project.get('passed')!r})")
    else:
        check(isinstance(wrapper_exit, int) and wrapper_exit != 0, f'wrapperExit non-zero ({wrapper_exit!r})')
        check((counts.get('failed') or 0) >= 1, f"counts.failed >= 1 ({counts.get('failed')!r})")
        check(counts.get('didNotRun') == 0, f"counts.didNotRun 0 ({counts.get('didNotRun')!r})")
        for name, count in projects:
            project = by_project.get(name) or {}
            check(project.get('total') == count, f"byProject[{name}].total == {count} ({project.get('total')!r})")

    ok = all(results)
    print(f"206-run-check {label} --{mode}: {'PASS' if ok else 'FAIL'}")
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
