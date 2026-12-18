/**
 * Guards the inlang plugin modules of `project.inlang/settings.json`: every entry is a local file, tracked by git, whose SHA-256 and size equal the record in `i18n-plugins/PROVENANCE.json`, with the package's licence file beside it. The inlang SDK reads a local entry relative to the parent of the `.inlang` folder and imports it as code at compile time, so an entry that is a URL, a missing file or a changed file would make the compiled catalogue depend on something git does not pin.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const frontendDir = fileURLToPath(new URL('../../', import.meta.url));
const repoRoot = path.resolve(frontendDir, '../..');
const projectDir = path.join(frontendDir, 'project.inlang');
const provenancePath = path.join(frontendDir, 'i18n-plugins', 'PROVENANCE.json');

/** One vendored bundle as `PROVENANCE.json` records it. */
interface ProvenanceEntry {
  file: string;
  package: string;
  version: string;
  license: string;
  license_file: string;
  jsdelivr: string;
  tarball: string;
  path_in_tarball: string;
  bytes: number;
  sha256: string;
  verified_against: Array<string>;
}

const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const EXPECTED_PACKAGES = ['@inlang/plugin-message-format', '@inlang/plugin-m-function-matcher'];

function readModules(): Array<string> {
  const settings = JSON.parse(fs.readFileSync(path.join(projectDir, 'settings.json'), 'utf8'));
  return Array.isArray(settings.modules) ? settings.modules.map(String) : [];
}

function readProvenance(): Array<ProvenanceEntry> {
  return JSON.parse(fs.readFileSync(provenancePath, 'utf8')).bundles;
}

function resolveModule(entry: string): string {
  return path.resolve(path.dirname(projectDir), entry);
}

describe('inlang plugin modules', () => {
  test('every modules entry is a local path', () => {
    const modules = readModules();
    expect(modules.length).toBeGreaterThan(0);
    for (const entry of modules) expect(entry, entry).not.toMatch(URL_SCHEME);
  });

  test('every modules entry resolves to an existing, git-tracked file', () => {
    for (const entry of readModules()) {
      const file = resolveModule(entry);
      expect(fs.existsSync(file), `${entry} -> ${file}`).toBe(true);
      expect(() =>
        execFileSync('git', ['ls-files', '--error-unmatch', '--', path.relative(repoRoot, file)], {
          cwd: repoRoot,
          stdio: 'pipe'
        })
      ).not.toThrow();
    }
  });

  test('every module file matches the size and SHA-256 its provenance record gives', () => {
    const provenance = readProvenance();
    for (const entry of readModules()) {
      const file = resolveModule(entry);
      const record = provenance.find((bundle) => path.join(path.dirname(provenancePath), bundle.file) === file);
      expect(record, `no provenance record for ${entry}`).toBeDefined();
      const content = fs.readFileSync(file);
      expect(content.length, entry).toBe(record!.bytes);
      expect(createHash('sha256').update(content).digest('hex'), entry).toBe(record!.sha256);
    }
  });

  test('the provenance record and modules name the same files', () => {
    const recorded = readProvenance()
      .map((bundle) => path.join(path.dirname(provenancePath), bundle.file))
      .sort();
    expect(readModules().map(resolveModule).sort()).toEqual(recorded);
  });

  test('each provenance record is consistent with its own version', () => {
    const provenance = readProvenance();
    for (const name of EXPECTED_PACKAGES) {
      const record = provenance.find((bundle) => bundle.package === name);
      expect(record, name).toBeDefined();
      const { version } = record!;
      expect(version, name).toMatch(/^\d+\.\d+\.\d+$/);
      expect(record!.jsdelivr).toContain(`${name}@${version}/`);
      expect(record!.tarball).toContain(`-${version}.tgz`);
      expect(record!.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  test('every bundle has its licence file beside it', () => {
    for (const bundle of readProvenance()) {
      expect(bundle.license, bundle.file).toBe('MIT');
      const licenseFile = path.join(path.dirname(provenancePath), bundle.license_file);
      expect(fs.existsSync(licenseFile), `${bundle.file} -> ${bundle.license_file}`).toBe(true);
      expect(fs.readFileSync(licenseFile, 'utf8'), bundle.license_file).toMatch(/^MIT License\b/);
    }
  });
});
