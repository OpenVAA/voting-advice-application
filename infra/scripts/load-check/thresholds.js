/**
 * The per-step thresholds of the load checks, shared by `voter-journey.js` and `candidate-journey.js`, which set them as k6 thresholds, and `figure.mjs`, which decides with them whether a step met. It imports nothing, so the one file runs unchanged in Node and in k6.
 */

/** The page p95, in milliseconds, a step must stay under; for a candidate step, the page and `__data.json` p95. */
export const PAGE_P95_MS = 1000;
/** The relay p95, in milliseconds, a voter step must stay under. */
export const RELAY_P95_MS = 300;
/** The error rate a step must stay under. */
export const STEP_ERROR_RATE = 0.01;
/** The sign-in p95, in milliseconds, a candidate step must stay under. */
export const SIGN_IN_P95_MS = 2000;
/** The save p95, in milliseconds, a candidate step must stay under. */
export const SAVE_P95_MS = 1000;
/** The share of sign-ins a candidate step must complete. */
export const SIGN_IN_SUCCESS_RATE = 0.99;
