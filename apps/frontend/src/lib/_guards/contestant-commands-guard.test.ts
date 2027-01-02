/**
 * Everything the Contestant App stores for its user goes through a Command: no browser code writes with the data writer, and each Command is carried out through the abstract writer alone, which knows no database. What the user does with the session and the account is a Command too, run in the browser over the writer, and the identity provider's redirect is the one act that is none. The preferred locale, which the server stores while it loads a protected page, is no act of the user.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { CONTESTANT_APP_COMMANDS } from '#lib/commands/contestant/index.ts';
import { contestantAppCommandHandlers } from '#lib/server/commands/contestant/index.ts';
import { filesMatching, sourcesUnder } from './sources.testUtils';

const WRITES = [...Object.keys(CONTESTANT_APP_COMMANDS), 'overwriteAnswers'].join('|');

/** What leads to a Command: the callers and the context. */
const COMMAND_RECEIVERS = ['#commands', 'contestantCtx'];

/** The file whose `source` is the context. */
const NOTICES_FILE = 'lib/contestant/utils/entityNotices.svelte.ts';

/** The page whose form leads to the identity provider. */
const IDENTITY_PROVIDER_PAGE = 'routes/contestant/register/+page.svelte';

/** A call of a write on any receiver but those given. */
function writeOutside(receivers: ReadonlyArray<string>): RegExp {
  return new RegExp(`(?<!(?<![\\w$])(?:${receivers.join('|')})\\s*\\??)\\.\\s*(?:${WRITES})\\s*(?:\\?\\.\\s*)?\\(`);
}

describe('the writes of the Contestant App', () => {
  it('are made with the data writer by no browser code', () => {
    const browserCode = ['lib/contexts', 'lib/contestant', 'lib/dynamic-components', 'routes/contestant']
      .flatMap(sourcesUnder)
      .filter(({ file }) => !/\.server\.ts$/.test(file));
    expect(filesMatching(browserCode, writeOutside(COMMAND_RECEIVERS))).toEqual([NOTICES_FILE]);
    const notices = browserCode.filter(({ file }) => file === NOTICES_FILE);
    expect(filesMatching(notices, writeOutside([...COMMAND_RECEIVERS, 'source']))).toEqual([]);
  });

  it('are found on a writer held in a variable of any name', () => {
    expect('const dw = prepareDataWriter(); return dw.acceptTermsOfUse();').toMatch(writeOutside(COMMAND_RECEIVERS));
  });
});

describe('the acts on the session and the account', () => {
  const contestantCode = ['lib/contestant', 'routes/contestant']
    .flatMap(sourcesUnder)
    .filter(({ file }) => !/\.server\.ts$/.test(file));

  it('are made by no screen with a writer or an auth context of its own', () => {
    expect(filesMatching(contestantCode, /\bgetAuthContext\b|\bprepareDataWriter\b/)).toEqual([]);
  });

  it("are posted by no form of a screen's own but the identity provider's redirect", () => {
    expect(filesMatching(contestantCode, /use:enhance|\bapplyAction\b/)).toEqual([IDENTITY_PROVIDER_PAGE]);
  });
});

describe('the Commands of the Contestant App', () => {
  it('each have what carries them out', () => {
    expect(Object.keys(contestantAppCommandHandlers).sort()).toEqual(Object.keys(CONTESTANT_APP_COMMANDS).sort());
  });

  it('reach the database through the writer they are given, and by no client or request of their own', () => {
    // `index.ts` is what builds the writer from the request.
    const handlers = sourcesUnder('lib/server/commands/contestant').filter(({ file }) => !file.endsWith('/index.ts'));
    expect(handlers.length).toBeGreaterThan(0);
    expect(filesMatching(handlers, /\blocals\b|\bApp\.Locals\b|\bcreateData\w*\b|supabase|\/adapters\//i)).toEqual([]);
  });
});

describe('the abstract data classes', () => {
  it('name no database they could be stored in', () => {
    const base = sourcesUnder('lib/api/base');
    expect(base.length).toBeGreaterThan(0);
    expect(filesMatching(base, /supabase|postgres|\/adapters\/|\brpc\b|\bSQLSTATE\b/i)).toEqual([]);
  });
});
