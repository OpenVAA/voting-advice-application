// @vitest-environment node
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PUBLIC_MODULE_FILES, PUBLIC_MODULES } from './extensionContract.js';
import { extensionAliases } from './vite.extensionAliases';

/**
 * The two public import modules of the downstream contract, as Vite and vitest resolve them.
 */
describe('extensionAliases', () => {
  const frontendDir = fileURLToPath(new URL('./', import.meta.url));
  const aliases = extensionAliases(frontendDir);

  function resolveId(id: string): string | undefined {
    return aliases.find(({ find }) => find.test(id))?.replacement;
  }

  it('answers one alias per public module', () => {
    expect(aliases).toHaveLength(2);
  });

  it('resolves the client module to src/lib/extension/index.ts, which exists', () => {
    const target = resolveId(PUBLIC_MODULES.client);
    expect(target).toBe(join(frontendDir, 'src/lib/extension/index.ts'));
    expect(existsSync(target!)).toBe(true);
  });

  it('resolves the server module to src/lib/server/extension/index.ts, which exists', () => {
    const target = resolveId(PUBLIC_MODULES.server);
    expect(target).toBe(join(frontendDir, 'src/lib/server/extension/index.ts'));
    expect(existsSync(target!)).toBe(true);
  });

  it('matches the names exactly, so neither alias shadows the other and no sub-path resolves', () => {
    expect(resolveId('$extension-server')).toBe(join(frontendDir, PUBLIC_MODULE_FILES.server));
    expect(resolveId('$extension/index.ts')).toBeUndefined();
    expect(resolveId('$extensions')).toBeUndefined();
    expect(resolveId('$extension-server/x')).toBeUndefined();
  });
});
