import { describe, expect, it } from 'vitest';
// @ts-expect-error -- a plain .mjs script without type declarations.
import { buildSbom, parseLocator, toComponent } from '../write-sbom.mjs';

const ROOT = { name: 'repo', version: '1.0.0' };
function line(value: string, version: string): string {
  return JSON.stringify({ value, children: { Version: version } });
}

describe('write-sbom', () => {
  it('reads a scoped locator and a patched one', () => {
    expect(parseLocator('@scope/name@npm:1.2.3')).toEqual({ name: '@scope/name', protocol: 'npm', reference: '1.2.3' });
    expect(parseLocator('typescript@patch:typescript@npm%3A6.0.3#optional!builtin<compat/typescript>').protocol).toBe(
      'patch'
    );
  });

  it('gives a scoped package its group and an encoded purl', () => {
    expect(toComponent(JSON.parse(line('@scope/name@npm:1.2.3', '1.2.3')))).toMatchObject({
      group: '@scope',
      name: 'name',
      version: '1.2.3',
      purl: 'pkg:npm/%40scope/name@1.2.3'
    });
  });

  it('leaves the workspaces out, sorts the rest and names each once', () => {
    const sbom = buildSbom(
      [
        line('zod@npm:4.0.0', '4.0.0'),
        line('@openvaa/core@workspace:packages/core', '0.1.0'),
        line('ajv@npm:8.0.0', '8.0.0'),
        line('zod@npm:4.0.0', '4.0.0'),
        ''
      ].join('\n'),
      ROOT
    );
    expect(sbom.components.map((c: { purl: string }) => c.purl)).toEqual(['pkg:npm/ajv@8.0.0', 'pkg:npm/zod@4.0.0']);
    expect(sbom).toMatchObject({ bomFormat: 'CycloneDX', specVersion: '1.6', metadata: { component: ROOT } });
  });

  it('refuses an empty list', () => {
    expect(() => buildSbom('', ROOT)).toThrow(/no package/);
  });
});
