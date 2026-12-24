// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  assertSupportedLocalesCompiled,
  extensionMessageKeys,
  instanceInlangProject,
  readInstanceMessages
} from './instanceMessages';

const FRONTEND_SETTINGS = {
  baseLocale: 'en',
  locales: ['en', 'fi'],
  modules: ['./i18n-plugins/plugin.js'],
  'plugin.inlang.messageFormat': {
    pathPattern: ['./messages/{locale}/about.json', './messages/{locale}/common.json']
  }
};

const FRONTEND_MESSAGES: Record<string, Record<string, unknown>> = {
  en: {
    about: { about: { title: 'About', body: '<p>Read <strong>this</strong></p>' } },
    common: {
      common: {
        hello: 'Hello {name}',
        count: [{ declarations: ['input n'], selectors: ['n'], match: { 'n=1': 'One item', 'n=*': '{n} items' } }]
      }
    }
  },
  fi: {
    about: { about: { title: 'Tietoa', body: '<p>Lue <strong>tämä</strong></p>' } },
    common: {
      common: {
        hello: 'Hei {name}',
        count: [{ declarations: ['input n'], selectors: ['n'], match: { 'n=1': 'Yksi', 'n=*': '{n} kohdetta' } }]
      }
    }
  }
};

let repoRoot: string;
let frontendDir: string;
let instanceDir: string;

beforeEach(() => {
  repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'instance-messages-'));
  frontendDir = path.join(repoRoot, 'apps', 'frontend');
  instanceDir = path.join(repoRoot, 'instance', 'messages');
  fs.mkdirSync(path.join(frontendDir, 'project.inlang'), { recursive: true });
  fs.writeFileSync(path.join(frontendDir, 'project.inlang', 'settings.json'), JSON.stringify(FRONTEND_SETTINGS));
  for (const [locale, files] of Object.entries(FRONTEND_MESSAGES)) {
    fs.mkdirSync(path.join(frontendDir, 'messages', locale), { recursive: true });
    for (const [namespace, content] of Object.entries(files))
      fs.writeFileSync(path.join(frontendDir, 'messages', locale, `${namespace}.json`), JSON.stringify(content));
  }
});

afterEach(() => {
  fs.rmSync(repoRoot, { recursive: true, force: true });
});

/** Writes `instance/messages/<filename>` with `content`, a string written as is or a value written as JSON. */
function writeInstanceFile(filename: string, content: unknown): void {
  fs.mkdirSync(instanceDir, { recursive: true });
  fs.writeFileSync(path.join(instanceDir, filename), typeof content === 'string' ? content : JSON.stringify(content));
}

function generatedSettingsPath(): string {
  return path.join(frontendDir, '.instance', 'project.inlang', 'settings.json');
}

describe('instanceInlangProject without instance messages', () => {
  test('no instance/messages directory returns the frontend project and writes nothing', () => {
    expect(instanceInlangProject({ frontendDir, repoRoot })).toBe('./project.inlang');
    expect(fs.existsSync(path.join(frontendDir, '.instance'))).toBe(false);
  });

  test('a directory holding no .json file returns the frontend project and writes nothing', () => {
    writeInstanceFile('README.md', '# notes');
    expect(instanceInlangProject({ frontendDir, repoRoot })).toBe('./project.inlang');
    expect(fs.existsSync(path.join(frontendDir, '.instance'))).toBe(false);
  });
});

/** Reads a merged catalogue file the generated project lists. */
function readMergedFile(locale: string, file: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(frontendDir, '.instance', 'messages', locale, file), 'utf8'));
}

describe('instanceInlangProject with instance messages', () => {
  test('points each overridden file at a merged copy, the others at the frontend files', () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {name}' } });
    expect(instanceInlangProject({ frontendDir, repoRoot })).toBe('./.instance/project.inlang');
    const written = fs.readFileSync(generatedSettingsPath(), 'utf8');
    expect(written.endsWith('}\n')).toBe(true);
    expect(JSON.parse(written)).toEqual({
      ...FRONTEND_SETTINGS,
      modules: ['../i18n-plugins/plugin.js'],
      'plugin.inlang.messageFormat': {
        pathPattern: ['../messages/{locale}/about.json', './messages/{locale}/common.json']
      }
    });
    expect(written).toBe(`${JSON.stringify(JSON.parse(written), null, 2)}\n`);
  });

  test('a merged copy holds the override in its locale and the frontend file unchanged in the others', () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {name}' } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect(readMergedFile('fi', 'common.json')).toEqual({
      common: { ...(FRONTEND_MESSAGES.fi.common as { common: object }).common, hello: 'Moi {name}' }
    });
    expect(readMergedFile('en', 'common.json')).toEqual(FRONTEND_MESSAGES.en.common);
    expect(fs.existsSync(path.join(frontendDir, '.instance', 'messages', 'fi', 'about.json'))).toBe(false);
  });

  test('a variant override replaces the whole frontend message', () => {
    const count = [{ declarations: ['input n'], selectors: ['n'], match: { 'n=*': '{n} things' } }];
    writeInstanceFile('en.json', { common: { count } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect((readMergedFile('en', 'common.json').common as Record<string, unknown>).count).toEqual(count);
  });

  test('an override of a key the locale file lacks is added at the path the base locale uses', () => {
    fs.writeFileSync(
      path.join(frontendDir, 'messages', 'fi', 'about.json'),
      JSON.stringify({ about: { body: '<p>Lue <strong>tämä</strong></p>' } })
    );
    writeInstanceFile('fi.json', { about: { title: 'Meistä' } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect(readMergedFile('fi', 'about.json')).toEqual({
      about: { body: '<p>Lue <strong>tämä</strong></p>', title: 'Meistä' }
    });
  });

  test('a merged copy no longer overridden is removed on the next run', () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {name}' } });
    instanceInlangProject({ frontendDir, repoRoot });
    writeInstanceFile('fi.json', { about: { title: 'Meistä' } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect(fs.existsSync(path.join(frontendDir, '.instance', 'messages', 'fi', 'common.json'))).toBe(false);
    expect(readMergedFile('fi', 'about.json')).toEqual({
      about: { ...(FRONTEND_MESSAGES.fi.about as { about: object }).about, title: 'Meistä' }
    });
  });

  test('readInstanceMessages returns the overrides of each locale that has an instance file', () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {name}' } });
    writeInstanceFile('en.json', { about: { title: 'About us' } });
    expect([...readInstanceMessages({ frontendDir, repoRoot }).overrides.keys()].sort()).toEqual(['en', 'fi']);
  });

  test('accepts nested and variant overrides that keep the frontend signature', () => {
    writeInstanceFile('en.json', {
      about: { body: '<p>Please <strong>read</strong></p>' },
      common: { count: [{ declarations: ['input n'], selectors: ['n'], match: { 'n=*': '{n} things' } }] }
    });
    expect([...readInstanceMessages({ frontendDir, repoRoot }).overrides.keys()]).toEqual(['en']);
  });
});

describe('instanceInlangProject with another overlay directory', () => {
  test('reads the messages of the directory OPENVAA_INSTANCE_DIR names, and the error names that directory', () => {
    const overlay = path.join(repoRoot, 'tests', 'fixture', 'instance', 'messages');
    fs.mkdirSync(overlay, { recursive: true });
    fs.writeFileSync(path.join(overlay, 'fi.json'), JSON.stringify({ common: { hello: 'Moi {name}' } }));
    const env = { OPENVAA_INSTANCE_DIR: 'tests/fixture/instance' };
    expect(instanceInlangProject({ frontendDir, repoRoot, env })).toBe('./.instance/project.inlang');
    expect((readMergedFile('fi', 'common.json').common as Record<string, unknown>).hello).toBe('Moi {name}');
    writeInstanceFile('fi.json', { common: { hello: 'Ignored {name}' } });
    expect(readInstanceMessages({ frontendDir, repoRoot, env }).overrides.get('fi')).toEqual({
      'common.hello': 'Moi {name}'
    });
    fs.writeFileSync(path.join(overlay, 'fi.json'), JSON.stringify({ common: { nope: 'x' } }));
    expect(() => readInstanceMessages({ frontendDir, repoRoot, env })).toThrow(
      /^tests\/fixture\/instance\/messages\/fi\.json: 'common\.nope'/
    );
  });
});

describe('instanceInlangProject with a default locale', () => {
  test("the frontend project's own base locale returns the frontend project and writes nothing", () => {
    expect(instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'en' })).toBe('./project.inlang');
    expect(fs.existsSync(path.join(frontendDir, '.instance'))).toBe(false);
  });

  test('another compiled locale writes the frontend settings with that base locale and no instance pattern', () => {
    expect(instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'fi' })).toBe('./.instance/project.inlang');
    expect(JSON.parse(fs.readFileSync(generatedSettingsPath(), 'utf8'))).toEqual({
      ...FRONTEND_SETTINGS,
      baseLocale: 'fi',
      modules: ['../i18n-plugins/plugin.js'],
      'plugin.inlang.messageFormat': {
        pathPattern: ['../messages/{locale}/about.json', '../messages/{locale}/common.json']
      }
    });
  });

  test('with instance messages, sets the base locale and lists the merged copy', () => {
    writeInstanceFile('en.json', { about: { title: 'About us' } });
    expect(instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'fi' })).toBe('./.instance/project.inlang');
    const settings = JSON.parse(fs.readFileSync(generatedSettingsPath(), 'utf8'));
    expect(settings.baseLocale).toBe('fi');
    expect(settings['plugin.inlang.messageFormat'].pathPattern).toEqual([
      './messages/{locale}/about.json',
      '../messages/{locale}/common.json'
    ]);
  });

  test("instance messages are still validated against the frontend project's base locale", () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {nimi}' } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'fi' })).toThrow(
      "'common.hello' must use the placeholders of the frontend message, {name}, but uses {nimi}"
    );
  });

  test('a locale that is not compiled fails, naming it and the compiled locales', () => {
    expect(() => instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'sv' })).toThrow(
      "The default locale 'sv' is not a compiled locale, so it cannot be the base locale (compiled: en, fi)."
    );
    expect(fs.existsSync(path.join(frontendDir, '.instance'))).toBe(false);
  });
});

describe('readInstanceMessages failures', () => {
  test('a key that is not in the frontend catalogue', () => {
    writeInstanceFile('fi.json', { common: { nope: 'x' } });
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*common\.nope/s
    );
  });

  test('a placeholder set that differs from the frontend message', () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {nimi}' } });
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*common\.hello.*\{name\}.*\{nimi\}/s
    );
  });

  test('an HTML tag set that differs from the frontend message', () => {
    writeInstanceFile('fi.json', { about: { title: '<script>x</script>' } });
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*about\.title/s
    );
  });

  test.each(['fi-FI.json', 'xx.json'])('a file name that is not a compiled locale: %s', (filename) => {
    writeInstanceFile(filename, { common: { hello: 'Moi {name}' } });
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(
      new RegExp(`instance/messages/${filename.replace('.', '\\.')}.*en, fi`, 's')
    );
  });

  test('invalid JSON', () => {
    writeInstanceFile('fi.json', '{ "common": ');
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(/instance\/messages\/fi\.json/);
  });

  test.each([
    ['an array', '[]'],
    ['a string', '"x"'],
    ['null', 'null']
  ])('a top level that is %s rather than an object', (_label, content) => {
    writeInstanceFile('fi.json', content);
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(/instance\/messages\/fi\.json/);
  });

  test('a symlinked message file', () => {
    const target = path.join(repoRoot, 'elsewhere.json');
    fs.writeFileSync(target, JSON.stringify({ common: { hello: 'Moi {name}' } }));
    fs.mkdirSync(instanceDir, { recursive: true });
    fs.symlinkSync(target, path.join(instanceDir, 'fi.json'));
    expect(() => readInstanceMessages({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*symbolic link/s
    );
    expect(fs.existsSync(path.join(frontendDir, '.instance'))).toBe(false);
  });

  test('a symlinked messages directory', () => {
    const target = path.join(repoRoot, 'elsewhere');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'fi.json'), JSON.stringify({ common: { hello: 'Moi {name}' } }));
    fs.mkdirSync(path.dirname(instanceDir), { recursive: true });
    fs.symlinkSync(target, instanceDir);
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(/instance\/messages.*symbolic link/s);
  });
});

describe('assertSupportedLocalesCompiled', () => {
  test('throws naming each supported locale with no compiled catalogue', () => {
    expect(() =>
      assertSupportedLocalesCompiled({
        supportedLocales: [{ code: 'en' }, { code: 'xx' }],
        compiledLocales: ['en', 'fi']
      })
    ).toThrow(/'xx'/);
  });

  test('returns undefined when every supported locale is compiled', () => {
    expect(
      assertSupportedLocalesCompiled({
        supportedLocales: [{ code: 'en' }, { code: 'fi' }],
        compiledLocales: ['en', 'fi']
      })
    ).toBeUndefined();
  });
});

describe('instanceInlangProject with local plugin modules', () => {
  const LOCAL_MODULES = ['./i18n-plugins/plugin-message-format.js', './i18n-plugins/plugin-m-function-matcher.js'];

  beforeEach(() => {
    fs.writeFileSync(
      path.join(frontendDir, 'project.inlang', 'settings.json'),
      JSON.stringify({ ...FRONTEND_SETTINGS, modules: LOCAL_MODULES })
    );
  });

  test('rebases local entries to the generated folder, keeping their order', () => {
    writeInstanceFile('fi.json', { common: { hello: 'Moi {name}' } });
    expect(instanceInlangProject({ frontendDir, repoRoot })).toBe('./.instance/project.inlang');
    expect(JSON.parse(fs.readFileSync(generatedSettingsPath(), 'utf8')).modules).toEqual([
      '../i18n-plugins/plugin-message-format.js',
      '../i18n-plugins/plugin-m-function-matcher.js'
    ]);
  });

  test('each rebased entry resolves to the file the original resolves to', () => {
    instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'fi' });
    const generatedRoot = path.dirname(path.dirname(generatedSettingsPath()));
    const rebased: Array<string> = JSON.parse(fs.readFileSync(generatedSettingsPath(), 'utf8')).modules;
    expect(rebased.map((entry) => path.resolve(generatedRoot, entry))).toEqual(
      LOCAL_MODULES.map((entry) => path.resolve(frontendDir, entry))
    );
  });
});

describe('downstream message namespaces', () => {
  const FIXTURE_EN = { title: 'Overview', greeting: 'Hello {name}', nested: { label: 'Projects' } };
  const FIXTURE_FI = { title: 'Yleiskatsaus', greeting: 'Hei {name}', nested: { label: 'Projektit' } };

  function readGeneratedSettings(): { 'plugin.inlang.messageFormat': { pathPattern: Array<string> } } {
    return JSON.parse(fs.readFileSync(generatedSettingsPath(), 'utf8'));
  }

  function readExtensionFile(locale: string, namespace = 'ext.fixture'): string {
    return fs.readFileSync(path.join(frontendDir, '.instance', 'messages', locale, `${namespace}.json`), 'utf8');
  }

  test('a namespace only in the default locale is generated for every compiled locale with its texts', () => {
    writeInstanceFile('en.json', { 'ext.fixture': FIXTURE_EN });
    expect(instanceInlangProject({ frontendDir, repoRoot })).toBe('./.instance/project.inlang');
    expect(readGeneratedSettings()['plugin.inlang.messageFormat'].pathPattern).toEqual([
      '../messages/{locale}/about.json',
      '../messages/{locale}/common.json',
      './messages/{locale}/ext.fixture.json'
    ]);
    for (const locale of ['en', 'fi'])
      expect(JSON.parse(readExtensionFile(locale))).toEqual({ 'ext.fixture': FIXTURE_EN });
  });

  test('nested, namespace-dotted and fully dotted spellings generate byte-equal files', () => {
    const spellings = [
      { ext: { fixture: FIXTURE_EN } },
      { 'ext.fixture': FIXTURE_EN },
      {
        'ext.fixture.title': FIXTURE_EN.title,
        'ext.fixture.greeting': FIXTURE_EN.greeting,
        'ext.fixture.nested.label': FIXTURE_EN.nested.label
      }
    ];
    const outputs = spellings.map((spelling) => {
      writeInstanceFile('en.json', spelling);
      instanceInlangProject({ frontendDir, repoRoot });
      return [readExtensionFile('en'), readExtensionFile('fi'), fs.readFileSync(generatedSettingsPath(), 'utf8')];
    });
    expect(outputs[1]).toEqual(outputs[0]);
    expect(outputs[2]).toEqual(outputs[0]);
  });

  test('a locale with the namespace keeps its own texts', () => {
    writeInstanceFile('en.json', { ext: { fixture: FIXTURE_EN } });
    writeInstanceFile('fi.json', { ext: { fixture: FIXTURE_FI } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect(JSON.parse(readExtensionFile('fi'))).toEqual({ 'ext.fixture': FIXTURE_FI });
    expect(JSON.parse(readExtensionFile('en'))).toEqual({ 'ext.fixture': FIXTURE_EN });
  });

  test('a locale missing a key of the namespace is refused, naming the file and the key', () => {
    writeInstanceFile('en.json', { ext: { fixture: FIXTURE_EN } });
    writeInstanceFile('fi.json', { ext: { fixture: { title: 'Yleiskatsaus', greeting: 'Hei {name}' } } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*'ext\.fixture\.nested\.label'/
    );
  });

  test('a locale with a key the default locale lacks is refused, naming the file and the key', () => {
    writeInstanceFile('en.json', { ext: { fixture: FIXTURE_EN } });
    writeInstanceFile('fi.json', { ext: { fixture: { ...FIXTURE_FI, extra: 'Lisä' } } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*'ext\.fixture\.extra'/
    );
  });

  test('a locale with another placeholder set is refused, naming the file and the key', () => {
    writeInstanceFile('en.json', { ext: { fixture: FIXTURE_EN } });
    writeInstanceFile('fi.json', { ext: { fixture: { ...FIXTURE_FI, greeting: 'Hei {nimi}' } } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*'ext\.fixture\.greeting'.*\{name\}/
    );
  });

  test('a namespace absent from the static default locale is refused', () => {
    writeInstanceFile('fi.json', { ext: { fixture: FIXTURE_FI } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      /instance\/messages\/fi\.json.*'ext\.fixture'.*en\.json/
    );
  });

  test('the default locale given is the one a namespace must be in', () => {
    writeInstanceFile('fi.json', { ext: { fixture: FIXTURE_FI } });
    instanceInlangProject({ frontendDir, repoRoot, defaultLocale: 'fi' });
    expect(JSON.parse(readExtensionFile('en'))).toEqual({ 'ext.fixture': FIXTURE_FI });
  });

  test.each([
    ['a bare ext', { ext: 'x' }, "'ext'"],
    ['a namespace leaf', { 'ext.fixture': 'x' }, "'ext.fixture'"],
    ['a nested namespace leaf', { ext: { fixture: 'x' } }, "'ext.fixture'"]
  ])('%s is refused with the namespace rule', (_name, content, key) => {
    writeInstanceFile('en.json', content);
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      new RegExp(`instance/messages/en\\.json: ${key.replace(/\./g, '\\.')}.*ext\\.<namespace>\\.<key>`)
    );
  });

  test('a key outside the ext. prefix is an override, refused as unknown as before', () => {
    writeInstanceFile('en.json', { extension: { x: 'y' } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      /'extension\.x' is not a message of the frontend catalogue/
    );
  });

  test('a key given twice by two spellings is refused, naming both', () => {
    writeInstanceFile('en.json', { 'ext.fixture.title': 'A', ext: { fixture: { title: 'B' } } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(
      /'ext\.fixture\.title'.*twice.*ext\.fixture\.title.*ext > fixture > title/
    );
  });

  test('a key that is both a message and a prefix of another is refused, naming both', () => {
    writeInstanceFile('en.json', { 'ext.a.b': 'x', ext: { a: { b: { c: 'y' } } } });
    expect(() => instanceInlangProject({ frontendDir, repoRoot })).toThrow(/'ext\.a\.b'.*'ext\.a\.b\.c'/);
  });

  test('an override and a namespace in one file are both applied', () => {
    writeInstanceFile('en.json', { common: { hello: 'Hi {name}' }, ext: { fixture: FIXTURE_EN } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect((readMergedFile('en', 'common.json').common as Record<string, unknown>).hello).toBe('Hi {name}');
    expect(JSON.parse(readExtensionFile('fi'))).toEqual({ 'ext.fixture': FIXTURE_EN });
    expect(readGeneratedSettings()['plugin.inlang.messageFormat'].pathPattern).toEqual([
      '../messages/{locale}/about.json',
      './messages/{locale}/common.json',
      './messages/{locale}/ext.fixture.json'
    ]);
  });

  test('readInstanceMessages keeps downstream messages out of the overrides', () => {
    writeInstanceFile('en.json', { common: { hello: 'Hi {name}' }, ext: { fixture: FIXTURE_EN } });
    expect(readInstanceMessages({ frontendDir, repoRoot }).overrides.get('en')).toEqual({
      'common.hello': 'Hi {name}'
    });
  });

  test('extensionMessageKeys lists every flattened key of the namespaces', () => {
    writeInstanceFile('en.json', { ext: { fixture: FIXTURE_EN }, 'ext.other.x': 'X' });
    expect([...extensionMessageKeys({ frontendDir, repoRoot })].sort()).toEqual([
      'ext.fixture.greeting',
      'ext.fixture.nested.label',
      'ext.fixture.title',
      'ext.other.x'
    ]);
  });

  test('extensionMessageKeys is empty without an overlay', () => {
    expect(extensionMessageKeys({ frontendDir, repoRoot }).size).toBe(0);
  });

  test('a namespace removed from the overlay leaves no generated file behind', () => {
    writeInstanceFile('en.json', { common: { hello: 'Hi {name}' }, ext: { fixture: FIXTURE_EN } });
    instanceInlangProject({ frontendDir, repoRoot });
    writeInstanceFile('en.json', { common: { hello: 'Hi {name}' } });
    instanceInlangProject({ frontendDir, repoRoot });
    expect(fs.existsSync(path.join(frontendDir, '.instance', 'messages', 'en', 'ext.fixture.json'))).toBe(false);
  });
});
