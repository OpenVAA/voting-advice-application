#!/usr/bin/env python3
"""Check an e2e-run.sh run directory's Playwright results.json.

Usage:
  e2e_check.py red   <run-dir> '<json list of expected failing test titles>'
      Exit 0 when the set of failed ("unexpected") test titles equals the list
      exactly and no test is flaky or skipped (did not run).
  e2e_check.py green <run-dir> <baseline-dir>[,<baseline-dir>...] ['<json {project: count} overrides>']
      Exit 0 when every test passed ("expected" only) and each project's
      passed count equals its baseline: the per-project passed counts of the
      baseline runs (a later dir overrides an earlier one), then the overrides.
      A project in the run with no baseline is a failure.
Both modes print the per-project table they judged.
"""
import collections
import json
import sys


def walk(run_dir):
    with open(f"{run_dir}/results.json") as fh:
        report = json.load(fh)
    rows = []

    def visit(suite):
        for spec in suite.get("specs", []):
            for test in spec.get("tests", []):
                rows.append((test.get("projectName"), spec.get("title"), test.get("status")))
        for child in suite.get("suites", []):
            visit(child)

    for suite in report.get("suites", []):
        visit(suite)
    return rows


def passed_by_project(rows):
    counts = collections.Counter()
    for project, _, status in rows:
        if status == "expected":
            counts[project] += 1
    return counts


def red(run_dir, expected_json):
    rows = walk(run_dir)
    failed = {title for _, title, status in rows if status == "unexpected"}
    other = [(p, t, s) for p, t, s in rows if s not in ("expected", "unexpected")]
    want = set(json.loads(expected_json))
    print("failed:", sorted(failed))
    print("expected failing:", sorted(want))
    print("flaky/skipped:", other)
    return 0 if failed == want and not other else 1


def green(run_dir, baseline_dirs, overrides_json="{}"):
    rows = walk(run_dir)
    bad = [(p, t, s) for p, t, s in rows if s != "expected"]
    baseline = {}
    for d in baseline_dirs.split(","):
        baseline.update(passed_by_project(walk(d)))
    baseline.update(json.loads(overrides_json))
    run = passed_by_project(rows)
    projects = sorted({p for p, _, _ in rows})
    diff = []
    for p in projects:
        mark = "" if run.get(p, 0) == baseline.get(p) else "  <-- differs"
        if mark:
            diff.append(p)
        print(f"{p}: passed {run.get(p, 0)}, baseline {baseline.get(p)}{mark}")
    print("total passed:", sum(run.values()), "not passed:", bad)
    return 0 if not bad and not diff else 1


if __name__ == "__main__":
    mode, *args = sys.argv[1:]
    sys.exit(red(*args) if mode == "red" else green(*args))
