# 207-15 CI evidence: ci-evidence/207-final-3

The phase-end CI evidence run after the code-review gap closure 207-15. The commit is source-only (parent `origin/main` 340a20070, `.planning/` removed), its tree equal to HEAD `9f657fcee` outside `.planning/`, scanned before the push with the job's image `ghcr.io/trufflesecurity/trufflehog:3.97.9` and the repo's config and exclude list (`SCAN_EXIT=0`, 0 verified and 0 unverified). The operator said "push" (approval record `tmp/183-evidence/207-15-ci.20261210T191536Z.9f657fcee.txt`).

```
CI_PUSHED=yes
CI_ATTEMPT_KEY=207-15-ci
PUSH_COMMIT=40eeee6f9b121727b9e839d98f68393be94869ad
PUSH_PLANNING_PATHS=0
SCAN_EXIT=0
CI_RUN_ID=48626024304
CI_RUN_URL=https://github.com/OpenVAA/voting-advice-application/actions/runs/48626024304
CI_HEAD_SHA=40eeee6f9b121727b9e839d98f68393be94869ad
CI_HEAD_SHA_EQUALS_PUSH_COMMIT=yes
CI_CONCLUSION=success
CI_JOB_COUNT=13
JOB=sql-lint conclusion=success
JOB=frontend-and-shared-module-validation conclusion=success
JOB=e2e-visual conclusion=success
JOB=secret-scan conclusion=success
JOB=skill-drift-check conclusion=success
JOB=supabase-tests conclusion=success
JOB=dev-seed-integration conclusion=success
JOB=node-engine-range-negative-control conclusion=success
JOB=dependency-audit conclusion=success
JOB=docker-image-build conclusion=success
JOB=supabase-types-drift conclusion=success
JOB=infra-validate conclusion=success
JOB=e2e-tests conclusion=success
```
