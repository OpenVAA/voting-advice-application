# Phase 210 deferred items

Out-of-scope findings met while executing this phase. Not fixed here.

## From 210-01

- **`yarn test:unit:infra` is red on macOS when `TMPDIR` ends with `/`** (measured 2026-12-08, HEAD `19c0b5b2e`).
  `infra/scripts/load-check.test.ts` > `candidate-load-check.sh` > "refuses every unsafe target, …" fails on the
  self-test case `accounts-mounted-read-only`: the self-test builds its state directory as `${TMPDIR:-/tmp}/…`, which
  keeps the double slash of macOS's default `TMPDIR` (`/var/folders/…/T/`), and compares it with the accounts path
  the wrapper normalised. `TMPDIR=<a path without the trailing slash> yarn test:unit:infra` passes 963/963. The file
  is phase 207's (`8b653a31e`, `650f461ac`); no file of 210-01 touches it.
- **`yarn typecheck:tests` is red in this tree** (measured 2026-12-08 at `a34396fc5`, run directly, exit 2, 11 errors):
  `Buffer` not assignable to `Uint8Array<ArrayBufferLike>` in `packages/dev-seed/src/writer.ts`,
  `tests/tests/fixtures/shared/relayProxy.fixture.ts`, `tests/tests/specs/contestant/contestant-journey.spec.ts`,
  `tests/tests/support/mockOidcIssuer.ts`, `tests/tests/utils/mockOidcIssuer.test.ts` and
  `tests/tests/utils/tcpForward.test.ts` (TypeScript 6.0.3, `@types/node` 24.19.2 installed). No file of 210-01 is
  among them; `yarn lint:check` stops at its first link here anyway (the docs lint on the uncommitted
  `navigation.config.ts`), so this link is not reached by the chain in this tree.
  status: acknowledged
