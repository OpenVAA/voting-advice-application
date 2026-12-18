// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { MESSAGE_NAMESPACE_PREFIX } from '../../extensionContract.js';

const messagesDir = fileURLToPath(new URL('../../messages/', import.meta.url));
const bareNamespace = MESSAGE_NAMESPACE_PREFIX.slice(0, -1);

/** Every catalogue file under `messages/<locale>/`, relative to `messages/`. */
function catalogueFiles(): Array<string> {
  return fs
    .readdirSync(messagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((locale) =>
      fs
        .readdirSync(path.join(messagesDir, locale.name))
        .filter((name) => name.endsWith('.json'))
        .map((name) => `${locale.name}/${name}`)
    );
}

function isReserved(name: string): boolean {
  return name === bareNamespace || name.startsWith(MESSAGE_NAMESPACE_PREFIX);
}

describe('the upstream catalogue leaves the downstream namespace prefix free', () => {
  test('the catalogue has files to check', () => {
    expect(catalogueFiles().length).toBeGreaterThan(0);
  });

  test(`no catalogue file is named for a namespace beginning '${MESSAGE_NAMESPACE_PREFIX}'`, () => {
    expect(catalogueFiles().filter((file) => isReserved(path.basename(file, '.json')))).toEqual([]);
  });

  test(`no catalogue file holds a top-level key '${bareNamespace}' or beginning '${MESSAGE_NAMESPACE_PREFIX}'`, () => {
    const offending = catalogueFiles().flatMap((file) =>
      Object.keys(JSON.parse(fs.readFileSync(path.join(messagesDir, file), 'utf8')))
        .filter(isReserved)
        .map((key) => `${file}: ${key}`)
    );
    expect(offending).toEqual([]);
  });
});
