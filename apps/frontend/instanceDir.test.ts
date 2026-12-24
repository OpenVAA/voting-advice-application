// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { instanceDir } from './instanceDir.js';

/**
 * The one resolver of the overlay directory. Each case uses a throwaway directory as the repository root, so nothing here reads the checkout's own `instance/`.
 */
describe('instanceDir', () => {
  const roots: Array<string> = [];

  function makeRoot(): string {
    const root = mkdtempSync(join(tmpdir(), 'openvaa-instance-dir-'));
    roots.push(root);
    return root;
  }

  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  it('answers <repo>/instance when the variable is unset', () => {
    const repoRoot = makeRoot();
    expect(instanceDir({ repoRoot, env: {} })).toBe(join(repoRoot, 'instance'));
  });

  it('answers <repo>/instance when the variable is empty', () => {
    const repoRoot = makeRoot();
    expect(instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: '' } })).toBe(join(repoRoot, 'instance'));
  });

  it('answers an absolute directory inside the repository as it is', () => {
    const repoRoot = makeRoot();
    const overlay = join(repoRoot, 'tests', 'fixture', 'instance');
    expect(instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: overlay } })).toBe(overlay);
  });

  it('resolves a relative directory against the repository root', () => {
    const repoRoot = makeRoot();
    expect(instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: 'tests/fixture/instance' } })).toBe(
      join(repoRoot, 'tests', 'fixture', 'instance')
    );
  });

  it('refuses a relative directory that leaves the repository, naming the value', () => {
    const repoRoot = makeRoot();
    expect(() => instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: '../elsewhere' } })).toThrow(
      /'\.\.\/elsewhere'.*outside the repository/
    );
  });

  it('refuses an absolute directory outside the repository, naming the value', () => {
    const repoRoot = makeRoot();
    const outside = makeRoot();
    expect(() => instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: outside } })).toThrow(
      new RegExp(`'${outside.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'.*outside the repository`)
    );
  });

  it('refuses the repository root itself', () => {
    const repoRoot = makeRoot();
    expect(() => instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: '.' } })).toThrow(/repository root itself/);
  });

  it('refuses a non-default directory holding staticSettings.json, naming the file', () => {
    const repoRoot = makeRoot();
    const overlay = join(repoRoot, 'tests', 'fixture', 'instance');
    mkdirSync(overlay, { recursive: true });
    writeFileSync(join(overlay, 'staticSettings.json'), '{}');
    expect(() => instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: 'tests/fixture/instance' } })).toThrow(
      /tests\/fixture\/instance\/staticSettings\.json/
    );
  });

  it('accepts staticSettings.json in the default directory', () => {
    const repoRoot = makeRoot();
    mkdirSync(join(repoRoot, 'instance'), { recursive: true });
    writeFileSync(join(repoRoot, 'instance', 'staticSettings.json'), '{}');
    expect(instanceDir({ repoRoot, env: {} })).toBe(join(repoRoot, 'instance'));
  });

  it('treats the default directory named explicitly as the default', () => {
    const repoRoot = makeRoot();
    mkdirSync(join(repoRoot, 'instance'), { recursive: true });
    writeFileSync(join(repoRoot, 'instance', 'staticSettings.json'), '{}');
    expect(instanceDir({ repoRoot, env: { OPENVAA_INSTANCE_DIR: 'instance' } })).toBe(join(repoRoot, 'instance'));
  });
});
