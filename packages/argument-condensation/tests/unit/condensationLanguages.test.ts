import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { CONDENSATION_LANGUAGES } from '../../src/api';

const PROMPTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/core/condensation/prompts');

describe('CONDENSATION_LANGUAGES', () => {
  test.each(CONDENSATION_LANGUAGES)('has a prompt directory for %s', (language) => {
    const dir = path.join(PROMPTS_DIR, language);
    expect(existsSync(dir) && statSync(dir).isDirectory()).toBe(true);
  });
});
