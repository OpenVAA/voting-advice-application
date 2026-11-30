/**
 * Specification for the analytics configuration resolver: the defaults with nothing set, normalisation, each vocabulary, the PostHog key and host, the flush interval and its bounds, the notice facts (retention, controller, processor) read whenever a provider is configured, the fail-safe to provider `none` on any problem, the projection, and the start-up rule that names variables and never a key and leaves the notice variables to the logged problems.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import {
  ANALYTICS_NOTICE_ENV,
  analyticsStartupProblems,
  DEFAULT_FLUSH_INTERVAL_MS,
  DEFAULT_POSTHOG_HOST,
  MAX_CONTROLLER_NAME_LENGTH,
  MAX_FLUSH_INTERVAL_MS,
  MAX_RETENTION_DAYS,
  MIN_FLUSH_INTERVAL_MS,
  MIN_RETENTION_DAYS,
  resolveAnalyticsConfig,
  toProjection
} from './config';

/** A key value planted to prove it never reaches a problem or a start-up line. */
const PLANTED_KEY = 'phc_planted_zz9';

/** A complete, valid set of the notice variables, which every configured provider needs. */
const NOTICE: Readonly<Record<string, string>> = {
  ANALYTICS_RETENTION_DAYS: '30',
  ANALYTICS_CONTROLLER_NAME: 'Example Organisation',
  ANALYTICS_CONTROLLER_CONTACT: 'privacy@example.org'
};

/** The notice facts {@link NOTICE} resolves to, for a given processor. */
function noticeOf(processor: string) {
  return {
    retentionDays: 30,
    controller: { name: 'Example Organisation', contact: 'privacy@example.org' },
    processor
  };
}

describe('resolveAnalyticsConfig', () => {
  it('resolves an empty environment to provider `none`, the gated consent mode and the memory visit-id mode', () => {
    expect(resolveAnalyticsConfig({})).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: []
    });
  });

  it('normalises case and surrounding whitespace before the vocabulary check', () => {
    expect(resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: '  LOG  ' })).toEqual({
      config: {
        provider: 'log',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        notice: noticeOf('log')
      },
      problems: []
    });
  });

  it('treats a whitespace-only value as unset', () => {
    expect(
      resolveAnalyticsConfig({ ANALYTICS_PROVIDER: '   ', ANALYTICS_CONSENT_MODE: ' ', ANALYTICS_VISIT_ID_MODE: '\t' })
    ).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: []
    });
  });

  it('reports a provider outside the vocabulary and resolves to `none`', () => {
    expect(resolveAnalyticsConfig({ ANALYTICS_PROVIDER: 'umbrella' })).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: [{ variable: 'ANALYTICS_PROVIDER', reason: 'invalid', provided: 'umbrella' }]
    });
  });

  it('reports `posthog` with no key as a missing key, without a provided value, and resolves to `none`', () => {
    expect(resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'posthog' })).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: [{ variable: 'ANALYTICS_POSTHOG_KEY', reason: 'missing' }]
    });
  });

  it('resolves `posthog` with a key and no host to the default host', () => {
    expect(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'posthog', ANALYTICS_POSTHOG_KEY: PLANTED_KEY })
    ).toEqual({
      config: {
        provider: 'posthog',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        posthog: { host: DEFAULT_POSTHOG_HOST, key: PLANTED_KEY },
        notice: noticeOf('posthog-eu')
      },
      problems: []
    });
    expect(DEFAULT_POSTHOG_HOST).toBe('https://eu.i.posthog.com');
  });

  it('reduces an `https:` host to its origin, so a path or trailing slash cannot change the destination', () => {
    expect(
      resolveAnalyticsConfig({
        ...NOTICE,
        ANALYTICS_PROVIDER: 'posthog',
        ANALYTICS_POSTHOG_KEY: ` ${PLANTED_KEY} `,
        ANALYTICS_POSTHOG_HOST: ' https://PostHog.Example.org:8443/ingest/path/?q=1#x '
      })
    ).toEqual({
      config: {
        provider: 'posthog',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        posthog: { host: 'https://posthog.example.org:8443', key: PLANTED_KEY },
        notice: noticeOf('posthog-other')
      },
      problems: []
    });
  });

  it('accepts an `http:` host on `localhost` and on `127.0.0.1`', () => {
    for (const [raw, origin] of [
      ['http://localhost:8010/', 'http://localhost:8010'],
      ['http://127.0.0.1:8010/capture', 'http://127.0.0.1:8010']
    ]) {
      expect(
        resolveAnalyticsConfig({
          ...NOTICE,
          ANALYTICS_PROVIDER: 'posthog',
          ANALYTICS_POSTHOG_KEY: PLANTED_KEY,
          ANALYTICS_POSTHOG_HOST: raw
        })
      ).toEqual({
        config: {
          provider: 'posthog',
          consentMode: 'gated',
          visitIdMode: 'memory',
          flushIntervalMs: 2000,
          posthog: { host: origin, key: PLANTED_KEY },
          notice: noticeOf('posthog-other')
        },
        problems: []
      });
    }
  });

  it('reports a host that is not `https:` or loopback `http:` as invalid, without a provided value, and resolves to `none`', () => {
    for (const host of [
      'http://eu.i.posthog.com',
      'ftp://eu.i.posthog.com',
      'not a url',
      'eu.i.posthog.com',
      'http://10.0.0.1'
    ]) {
      expect(
        resolveAnalyticsConfig({
          ...NOTICE,
          ANALYTICS_PROVIDER: 'posthog',
          ANALYTICS_POSTHOG_KEY: PLANTED_KEY,
          ANALYTICS_POSTHOG_HOST: host
        })
      ).toEqual({
        config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
        problems: [{ variable: 'ANALYTICS_POSTHOG_HOST', reason: 'invalid' }]
      });
    }
  });

  it('resolves the non-default consent and visit-id modes', () => {
    expect(
      resolveAnalyticsConfig({
        ...NOTICE,
        ANALYTICS_PROVIDER: 'log',
        ANALYTICS_CONSENT_MODE: 'FREE',
        ANALYTICS_VISIT_ID_MODE: 'none'
      })
    ).toEqual({
      config: {
        provider: 'log',
        consentMode: 'free',
        visitIdMode: 'none',
        flushIntervalMs: 2000,
        notice: noticeOf('log')
      },
      problems: []
    });
  });

  it('reports a consent mode outside its vocabulary and resolves the provider to `none`', () => {
    expect(resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_CONSENT_MODE: 'always' })).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: [{ variable: 'ANALYTICS_CONSENT_MODE', reason: 'invalid', provided: 'always' }]
    });
  });

  it('reports a visit-id mode outside its vocabulary and resolves the provider to `none`, keeping the valid consent mode', () => {
    expect(
      resolveAnalyticsConfig({
        ...NOTICE,
        ANALYTICS_PROVIDER: 'log',
        ANALYTICS_CONSENT_MODE: 'free',
        ANALYTICS_VISIT_ID_MODE: 'cookie'
      })
    ).toEqual({
      config: { provider: 'none', consentMode: 'free', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: [{ variable: 'ANALYTICS_VISIT_ID_MODE', reason: 'invalid', provided: 'cookie' }]
    });
  });

  it('ignores the PostHog variables for providers `log` and `none`', () => {
    expect(
      resolveAnalyticsConfig({
        ...NOTICE,
        ANALYTICS_PROVIDER: 'log',
        ANALYTICS_POSTHOG_KEY: '',
        ANALYTICS_POSTHOG_HOST: 'not a url'
      })
    ).toEqual({
      config: {
        provider: 'log',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        notice: noticeOf('log')
      },
      problems: []
    });
    expect(
      resolveAnalyticsConfig({
        ANALYTICS_PROVIDER: 'none',
        ANALYTICS_POSTHOG_KEY: '',
        ANALYTICS_POSTHOG_HOST: 'not a url'
      })
    ).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: []
    });
  });

  it('never throws and resolves to defaults for a non-string value', () => {
    const hostile: ReadonlyArray<unknown> = [null, 0, true, {}, [], () => 'log'];
    for (const value of hostile) {
      const env = {
        ANALYTICS_PROVIDER: value,
        ANALYTICS_CONSENT_MODE: value,
        ANALYTICS_FLUSH_INTERVAL_MS: value
      } as unknown as Record<string, string | undefined>;
      expect(resolveAnalyticsConfig(env)).toEqual({
        config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
        problems: []
      });
    }
  });

  it('never puts the key into a problem', () => {
    const { problems } = resolveAnalyticsConfig({
      ...NOTICE,
      ANALYTICS_PROVIDER: 'posthog',
      ANALYTICS_POSTHOG_KEY: PLANTED_KEY,
      ANALYTICS_POSTHOG_HOST: `https://${PLANTED_KEY}@:bad`
    });
    expect(problems).toEqual([{ variable: 'ANALYTICS_POSTHOG_HOST', reason: 'invalid' }]);
    expect(JSON.stringify(problems)).not.toContain(PLANTED_KEY);
  });
});

describe('resolveAnalyticsConfig: the flush interval', () => {
  it('pins the default at 2000 ms and the accepted range at 500 to 600000 ms', () => {
    expect(DEFAULT_FLUSH_INTERVAL_MS).toBe(2000);
    expect(MIN_FLUSH_INTERVAL_MS).toBe(500);
    expect(MAX_FLUSH_INTERVAL_MS).toBe(600000);
  });

  it.each([
    ['unset', undefined],
    ['blank', ''],
    ['whitespace only', ' \t ']
  ])('resolves an interval that is %s to the default, with no problem', (_label, value) => {
    expect(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_FLUSH_INTERVAL_MS: value })
    ).toEqual({
      config: {
        provider: 'log',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        notice: noticeOf('log')
      },
      problems: []
    });
  });

  it.each([
    ['500', 500],
    ['600000', 600000],
    [' 2000 ', 2000]
  ])('takes the interval %j as %i ms, trimmed as every value is', (value, expected) => {
    expect(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_FLUSH_INTERVAL_MS: value })
    ).toEqual({
      config: {
        provider: 'log',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: expected,
        notice: noticeOf('log')
      },
      problems: []
    });
  });

  it.each(['499', '600001', '2s', '1e3', '-1'])(
    'reports the interval %j as invalid, without a provided value, and resolves the provider to `none` and the interval to the default',
    (value) => {
      expect(
        resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_FLUSH_INTERVAL_MS: value })
      ).toEqual({
        config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
        problems: [{ variable: 'ANALYTICS_FLUSH_INTERVAL_MS', reason: 'invalid' }]
      });
    }
  );

  it('keeps a valid interval when another variable has a problem', () => {
    expect(resolveAnalyticsConfig({ ANALYTICS_PROVIDER: 'umbrella', ANALYTICS_FLUSH_INTERVAL_MS: '600000' })).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 600000 },
      problems: [{ variable: 'ANALYTICS_PROVIDER', reason: 'invalid', provided: 'umbrella' }]
    });
  });

  it('never puts the interval value into a problem', () => {
    const value = '7777777';
    const { problems } = resolveAnalyticsConfig({ ANALYTICS_FLUSH_INTERVAL_MS: value });
    expect(problems).toEqual([{ variable: 'ANALYTICS_FLUSH_INTERVAL_MS', reason: 'invalid' }]);
    expect(JSON.stringify(problems)).not.toContain(value);
  });
});

describe('resolveAnalyticsConfig: the notice facts', () => {
  it('pins the accepted retention at 1 to 3650 days and the controller name at 200 characters', () => {
    expect(MIN_RETENTION_DAYS).toBe(1);
    expect(MAX_RETENTION_DAYS).toBe(3650);
    expect(MAX_CONTROLLER_NAME_LENGTH).toBe(200);
    expect(ANALYTICS_NOTICE_ENV).toEqual([
      'ANALYTICS_RETENTION_DAYS',
      'ANALYTICS_CONTROLLER_NAME',
      'ANALYTICS_CONTROLLER_CONTACT'
    ]);
  });

  it('resolves the retention, the controller and the processor `log` for provider `log`', () => {
    expect(resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log' })).toEqual({
      config: {
        provider: 'log',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        notice: noticeOf('log')
      },
      problems: []
    });
  });

  it.each([
    [undefined, 'posthog-eu'],
    ['https://eu.i.posthog.com', 'posthog-eu'],
    ['https://us.i.posthog.com', 'posthog-us'],
    ['https://us.i.posthog.com/', 'posthog-us'],
    ['http://localhost:8010', 'posthog-other'],
    ['https://posthog.example.org', 'posthog-other']
  ])('derives the processor of the PostHog host %j as %s', (host, processor) => {
    const { config, problems } = resolveAnalyticsConfig({
      ...NOTICE,
      ANALYTICS_PROVIDER: 'posthog',
      ANALYTICS_POSTHOG_KEY: PLANTED_KEY,
      ANALYTICS_POSTHOG_HOST: host
    });
    expect(problems).toEqual([]);
    expect(config.notice?.processor).toBe(processor);
  });

  it('trims the controller name and contact', () => {
    const { config } = resolveAnalyticsConfig({
      ANALYTICS_PROVIDER: 'log',
      ANALYTICS_RETENTION_DAYS: ' 90 ',
      ANALYTICS_CONTROLLER_NAME: '  Example Organisation ',
      ANALYTICS_CONTROLLER_CONTACT: ' https://example.org/privacy '
    });
    expect(config.notice).toEqual({
      retentionDays: 90,
      controller: { name: 'Example Organisation', contact: 'https://example.org/privacy' },
      processor: 'log'
    });
  });

  it.each(ANALYTICS_NOTICE_ENV)(
    'reports %s as missing when unset with a provider configured, and resolves to `none` with no notice',
    (variable) => {
      for (const provider of ['log', 'posthog']) {
        const env: Record<string, string | undefined> = {
          ...NOTICE,
          ANALYTICS_PROVIDER: provider,
          ANALYTICS_POSTHOG_KEY: PLANTED_KEY,
          [variable]: undefined
        };
        const { config, problems } = resolveAnalyticsConfig(env);
        expect(problems).toEqual([{ variable, reason: 'missing' }]);
        expect(config.provider).toBe('none');
        expect('notice' in config).toBe(false);
      }
    }
  );

  it('reports all three as missing when none is set', () => {
    expect(resolveAnalyticsConfig({ ANALYTICS_PROVIDER: 'log' }).problems).toEqual([
      { variable: 'ANALYTICS_RETENTION_DAYS', reason: 'missing' },
      { variable: 'ANALYTICS_CONTROLLER_NAME', reason: 'missing' },
      { variable: 'ANALYTICS_CONTROLLER_CONTACT', reason: 'missing' }
    ]);
  });

  it.each(['1', '3650'])('accepts the retention %j', (value) => {
    const { config, problems } = resolveAnalyticsConfig({
      ...NOTICE,
      ANALYTICS_PROVIDER: 'log',
      ANALYTICS_RETENTION_DAYS: value
    });
    expect(problems).toEqual([]);
    expect(config.notice?.retentionDays).toBe(Number(value));
  });

  it.each(['0', '3651', '12.5', 'abc', '-5', '1e2', '30 days'])(
    'reports the retention %j as invalid, without a provided value',
    (value) => {
      const { config, problems } = resolveAnalyticsConfig({
        ...NOTICE,
        ANALYTICS_PROVIDER: 'log',
        ANALYTICS_RETENTION_DAYS: value
      });
      expect(problems).toEqual([{ variable: 'ANALYTICS_RETENTION_DAYS', reason: 'invalid' }]);
      expect(config.provider).toBe('none');
      expect('notice' in config).toBe(false);
    }
  );

  it.each(['', '   '])('reports the blank controller name %j as missing', (value) => {
    expect(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_CONTROLLER_NAME: value }).problems
    ).toEqual([{ variable: 'ANALYTICS_CONTROLLER_NAME', reason: 'missing' }]);
  });

  it('accepts a controller name of exactly the cap and refuses a longer one, without a provided value', () => {
    const atCap = 'n'.repeat(MAX_CONTROLLER_NAME_LENGTH);
    expect(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_CONTROLLER_NAME: atCap }).config.notice
        ?.controller.name
    ).toBe(atCap);
    const tooLong = `${atCap}x`;
    const { problems } = resolveAnalyticsConfig({
      ...NOTICE,
      ANALYTICS_PROVIDER: 'log',
      ANALYTICS_CONTROLLER_NAME: tooLong
    });
    expect(problems).toEqual([{ variable: 'ANALYTICS_CONTROLLER_NAME', reason: 'invalid' }]);
    expect(JSON.stringify(problems)).not.toContain(tooLong);
  });

  it.each(['privacy@example.org', 'tietosuoja@kunta.fi', 'https://example.org/privacy', 'https://example.org'])(
    'accepts the controller contact %j',
    (contact) => {
      const { config, problems } = resolveAnalyticsConfig({
        ...NOTICE,
        ANALYTICS_PROVIDER: 'log',
        ANALYTICS_CONTROLLER_CONTACT: contact
      });
      expect(problems).toEqual([]);
      expect(config.notice?.controller.contact).toBe(contact);
    }
  );

  it.each([
    'http://example.org',
    'not an address',
    'javascript:alert(1)',
    'privacy@example',
    '<privacy@example.org>',
    'a b@example.org',
    'ftp://example.org'
  ])('reports the controller contact %j as invalid, without a provided value', (contact) => {
    const { config, problems } = resolveAnalyticsConfig({
      ...NOTICE,
      ANALYTICS_PROVIDER: 'log',
      ANALYTICS_CONTROLLER_CONTACT: contact
    });
    expect(problems).toEqual([{ variable: 'ANALYTICS_CONTROLLER_CONTACT', reason: 'invalid' }]);
    expect(JSON.stringify(problems)).not.toContain(contact);
    expect(config.provider).toBe('none');
  });

  it('reads none of the three for provider `none`, set or not', () => {
    expect(resolveAnalyticsConfig({ ANALYTICS_PROVIDER: 'none' })).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: []
    });
    expect(
      resolveAnalyticsConfig({
        ANALYTICS_RETENTION_DAYS: 'abc',
        ANALYTICS_CONTROLLER_NAME: 'n'.repeat(500),
        ANALYTICS_CONTROLLER_CONTACT: 'javascript:alert(1)'
      })
    ).toEqual({
      config: { provider: 'none', consentMode: 'gated', visitIdMode: 'memory', flushIntervalMs: 2000 },
      problems: []
    });
  });

  it('never carries a provided value in a notice problem', () => {
    const { problems } = resolveAnalyticsConfig({
      ANALYTICS_PROVIDER: 'log',
      ANALYTICS_RETENTION_DAYS: 'forever',
      ANALYTICS_CONTROLLER_NAME: 'n'.repeat(201),
      ANALYTICS_CONTROLLER_CONTACT: 'javascript:alert(1)'
    });
    expect(problems).toHaveLength(3);
    for (const problem of problems) expect('provided' in problem).toBe(false);
  });
});

describe('toProjection', () => {
  it('projects the modes and nothing else for provider `none`', () => {
    const projection = toProjection({
      provider: 'none',
      consentMode: 'gated',
      visitIdMode: 'memory',
      flushIntervalMs: 2000
    });
    expect(projection).toEqual({ active: false, consentMode: 'gated', visitIdMode: 'memory' });
    expect('notice' in projection).toBe(false);
  });

  it('projects the notice facts of an active configuration', () => {
    expect(
      toProjection({
        provider: 'log',
        consentMode: 'free',
        visitIdMode: 'none',
        flushIntervalMs: 2000,
        notice: noticeOf('log') as never
      })
    ).toEqual({ active: true, consentMode: 'free', visitIdMode: 'none', notice: noticeOf('log') });
    expect(
      toProjection({
        provider: 'posthog',
        consentMode: 'gated',
        visitIdMode: 'memory',
        flushIntervalMs: 2000,
        posthog: { host: DEFAULT_POSTHOG_HOST, key: PLANTED_KEY },
        notice: noticeOf('posthog-eu') as never
      })
    ).toEqual({ active: true, consentMode: 'gated', visitIdMode: 'memory', notice: noticeOf('posthog-eu') });
  });

  it('projects what a resolved environment holds: the notice facts when active, none of them when a notice variable is missing', () => {
    const active = toProjection(resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log' }).config);
    expect(active.notice).toEqual(noticeOf('log'));
    const inactive = toProjection(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'log', ANALYTICS_RETENTION_DAYS: '' }).config
    );
    expect(inactive).toEqual({ active: false, consentMode: 'gated', visitIdMode: 'memory' });
    expect('notice' in inactive).toBe(false);
  });

  it('carries neither the provider name, the host nor the key', () => {
    const projection = toProjection(
      resolveAnalyticsConfig({ ...NOTICE, ANALYTICS_PROVIDER: 'posthog', ANALYTICS_POSTHOG_KEY: PLANTED_KEY }).config
    );
    expect(Object.keys(projection).sort()).toEqual(['active', 'consentMode', 'notice', 'visitIdMode']);
    expect(Object.keys(projection.notice ?? {}).sort()).toEqual(['controller', 'processor', 'retentionDays']);
    expect(JSON.stringify(projection)).not.toContain(PLANTED_KEY);
    expect(JSON.stringify(projection)).not.toContain(DEFAULT_POSTHOG_HOST);
    expect(JSON.stringify(projection)).not.toContain('"provider"');
  });
});

describe('analyticsStartupProblems', () => {
  it('returns nothing for a clean environment', () => {
    expect(analyticsStartupProblems({})).toEqual([]);
  });

  it('names the missing key for `posthog` with no key', () => {
    expect(analyticsStartupProblems({ ANALYTICS_PROVIDER: 'posthog' })).toEqual(['ANALYTICS_POSTHOG_KEY']);
  });

  it('names each variable with a problem once, in resolution order', () => {
    expect(
      analyticsStartupProblems({
        ANALYTICS_PROVIDER: 'posthog',
        ANALYTICS_CONSENT_MODE: 'sometimes',
        ANALYTICS_VISIT_ID_MODE: 'cookie',
        ANALYTICS_POSTHOG_HOST: 'http://example.org'
      })
    ).toEqual(['ANALYTICS_CONSENT_MODE', 'ANALYTICS_VISIT_ID_MODE', 'ANALYTICS_POSTHOG_KEY', 'ANALYTICS_POSTHOG_HOST']);
  });

  it('names the flush interval for an invalid value and nothing for a valid one', () => {
    expect(analyticsStartupProblems({ ANALYTICS_FLUSH_INTERVAL_MS: '2s' })).toEqual(['ANALYTICS_FLUSH_INTERVAL_MS']);
    expect(analyticsStartupProblems({ ANALYTICS_FLUSH_INTERVAL_MS: '600000' })).toEqual([]);
  });

  it('leaves the notice variables out: a provider without them starts, inactive, with its problems logged', () => {
    expect(analyticsStartupProblems({ ANALYTICS_PROVIDER: 'log' })).toEqual([]);
    expect(resolveAnalyticsConfig({ ANALYTICS_PROVIDER: 'log' }).problems).toHaveLength(3);
    expect(
      analyticsStartupProblems({
        ANALYTICS_PROVIDER: 'log',
        ANALYTICS_RETENTION_DAYS: '0',
        ANALYTICS_CONTROLLER_NAME: 'n'.repeat(201),
        ANALYTICS_CONTROLLER_CONTACT: 'http://example.org'
      })
    ).toEqual([]);
  });

  it('still names the missing PostHog key when the notice variables are unset too', () => {
    expect(analyticsStartupProblems({ ANALYTICS_PROVIDER: 'posthog' })).toEqual(['ANALYTICS_POSTHOG_KEY']);
  });

  it('returns no string that holds the key value', () => {
    const lines = analyticsStartupProblems({
      ANALYTICS_PROVIDER: 'posthog',
      ANALYTICS_POSTHOG_KEY: PLANTED_KEY,
      ANALYTICS_POSTHOG_HOST: `http://${PLANTED_KEY}.example.org`
    });
    expect(lines).toEqual(['ANALYTICS_POSTHOG_HOST']);
    for (const line of lines) expect(line).not.toContain(PLANTED_KEY);
  });
});
