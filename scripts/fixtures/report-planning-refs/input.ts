// A fixture for the planning-reference report. Each counted line carries one reference.
import { describe, it } from 'vitest';

// Settled in phase 152 with the rest of the batch.
export const a = 1;

/**
 * The value follows D-08 and nothing else.
 */
export const b = 2;

/* The retry count came from D-A4. */
export const c = 3;

// Census-only shapes are not this report's: ruling D9, finding F9, C5(b), OB-1 and D4.
// A pointer in the bare form is allowed: see phase 12.
// UTF-16 is an encoding name, allowlisted.
export const d = 'D-08 in phase 152, D-A4 and § 3';
export const e = `
// D-08 inside a template literal is string content
`;

describe('the fixture', () => {
  it('keeps phase 152 and D-08 in a test title', () => undefined);
});
