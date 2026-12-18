import {
  SUPPORT_CONTEXT_MAX_BYTES,
  SUPPORT_TICKET_CONTEXT_KEYS,
  supportContextBytes,
  SupportTicketContextSchema
} from '@openvaa/app-shared';
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_CLIENT_ERROR_REPORT_BYTES } from '#lib/clientErrors/clientErrorReport.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { collectSupportContext, fitSupportContext } from './collectContext';
import type { WireReport } from '#lib/clientErrors/clientErrorReport.ts';

/**
 * The closed context of a support request: only the vocabulary's keys, each value checked, and always within the database's cap.
 */

/**
 * A uuid made of a number.
 * @param n - The number.
 */
function ID(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** The sources of a page that knows everything the vocabulary can hold. */
function fullSources(overrides: Partial<Parameters<typeof collectSupportContext>[1]> = {}) {
  return {
    appType: 'voter' as const,
    routeId: ROUTE.Questions,
    locale: 'fi',
    build: 'abc123',
    appVersion: '2.21.0',
    viewport: { width: 390, height: 844 },
    now: new Date('2026-12-18T10:00:00.000Z'),
    electionIds: [ID(1), ID(2)],
    constituencyIds: [ID(3)],
    signedIn: false,
    hasPassword: undefined,
    clientErrors: new Array<WireReport>(),
    ...overrides
  };
}

/** A sources object with every bounded value at its maximum. */
function maximalSources(clientErrors: Array<WireReport>) {
  return fullSources({
    routeId: ROUTE.Questions,
    locale: 'x'.repeat(16),
    build: 'b'.repeat(64),
    appVersion: 'v'.repeat(32),
    viewport: { width: 99999, height: 99999 },
    electionIds: [1, 2, 3, 4, 5].map(ID),
    constituencyIds: [6, 7, 8, 9, 10].map(ID),
    signedIn: true,
    hasPassword: true,
    clientErrors
  });
}

/**
 * A client error report as large as the reporter sends one, its index written into its message so a case can tell the reports apart.
 * @param index - The report's index, in the order sent.
 */
function largeReport(index: number): WireReport {
  const report: WireReport = {
    kind: 'error',
    routeId: '/(voters)/(located)/results/[[entityTypePlural]]/[[entityType]]/[[entityId]]',
    build: 'b'.repeat(64),
    error: {
      type: 'TypeError',
      message: `report-${index} ${'m'.repeat(290)}`,
      frames: Array.from({ length: 5 }, (_, i) => `fn${i} /_app/immutable/${'f'.repeat(220)}.js:${i}:1`.slice(0, 256))
    },
    forward: true
  };
  expect(new TextEncoder().encode(JSON.stringify(report)).byteLength).toBeLessThanOrEqual(
    MAX_CLIENT_ERROR_REPORT_BYTES
  );
  return report;
}

describe('collectSupportContext', () => {
  it('builds a context the shared schema parses from a full page', () => {
    const context = collectSupportContext({ errorStatus: 500, failure: 'read-failure' }, fullSources());

    expect(SupportTicketContextSchema.safeParse(context).success).toBe(true);
    expect(context).toMatchObject({
      app: 'voter',
      route_id: ROUTE.Questions,
      locale: 'fi',
      build: 'abc123',
      app_version: '2.21.0',
      viewport: '390x844',
      client_time: '2026-12-18T10:00:00.000Z',
      election_ids: [ID(1), ID(2)],
      constituency_ids: [ID(3)],
      error_status: 500,
      failure: 'read-failure',
      signed_in: false
    });
    expect('has_password' in context).toBe(false);
  });

  it('omits the route id of a route that is not a page, such as the error page of an unknown route', () => {
    const context = collectSupportContext({ errorStatus: 404 }, fullSources({ routeId: null }));

    expect('route_id' in context).toBe(false);
    expect(context.error_status).toBe(404);
  });

  it('cuts a list of seven elections to five and drops an id that is not a uuid', () => {
    const context = collectSupportContext(
      {},
      fullSources({ electionIds: [1, 2, 3, 4, 5, 6, 7].map(ID), constituencyIds: ['not-an-id', ID(9)] })
    );

    expect(context.election_ids).toEqual([1, 2, 3, 4, 5].map(ID));
    expect(context.constituency_ids).toEqual([ID(9)]);
  });

  it('drops a value that fails its rule and keeps the rest', () => {
    const context = collectSupportContext(
      { errorStatus: 302 },
      fullSources({ locale: 'x'.repeat(40), build: 'not a build!' })
    );

    expect('error_status' in context).toBe(false);
    expect('locale' in context).toBe(false);
    expect('build' in context).toBe(false);
    expect(context.app).toBe('voter');
  });

  it('never holds a key outside the vocabulary, and strips the reporter forward flag', () => {
    const context = collectSupportContext({}, maximalSources([largeReport(0)]));

    for (const key of Object.keys(context)) expect(SUPPORT_TICKET_CONTEXT_KEYS).toContain(key);
    expect(context.client_errors).toHaveLength(1);
    expect('forward' in context.client_errors![0]).toBe(false);
  });

  it('keeps one small client error report whole', () => {
    const small: WireReport = {
      kind: 'rejection',
      routeId: null,
      build: 'abc',
      error: { type: 'NonError', frames: [] }
    };

    const context = collectSupportContext({}, fullSources({ clientErrors: [small] }));

    expect(context.client_errors).toEqual([
      { kind: 'rejection', routeId: null, build: 'abc', error: { type: 'NonError', frames: [] } }
    ]);
  });

  it('keeps five client error reports of the largest size within the cap, the newest kept', () => {
    const reports = [0, 1, 2, 3, 4].map(largeReport);

    const context = collectSupportContext({ errorStatus: 500, failure: 'identity-provider' }, maximalSources(reports));

    expect(supportContextBytes(context)).toBeLessThanOrEqual(SUPPORT_CONTEXT_MAX_BYTES - 64);
    expect(SupportTicketContextSchema.safeParse(context).success).toBe(true);
    const kept = context.client_errors ?? [];
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.at(-1)!.error.message).toContain('report-4');
    expect(kept.every((report) => !report.error.message?.includes('report-0'))).toBe(true);
    expect(context.election_ids).toHaveLength(5);
  });

  it('shortens the last report, its frames and then its message, then drops the reports, and no other key', () => {
    const withoutReports = collectSupportContext({}, maximalSources([]));
    const reports = [largeReport(0), largeReport(1)].map(({ forward: _forward, ...report }) => report);
    const context = { ...withoutReports, client_errors: reports };
    const base = supportContextBytes(withoutReports);

    const fewerFrames = fitSupportContext(context, base + 1200);
    expect(fewerFrames.client_errors).toHaveLength(1);
    expect(fewerFrames.client_errors![0].error.message).toContain('report-1');
    expect(fewerFrames.client_errors![0].error.frames.length).toBeLessThan(5);
    expect(supportContextBytes(fewerFrames)).toBeLessThanOrEqual(base + 1200);

    const noMessage = fitSupportContext(context, base + 300);
    expect(noMessage.client_errors![0].error.frames).toEqual([]);
    expect('message' in noMessage.client_errors![0].error).toBe(false);

    const none = fitSupportContext(context, base);
    expect('client_errors' in none).toBe(false);
    expect(Object.keys(none).sort()).toEqual(Object.keys(withoutReports).sort());
    expect(context.client_errors).toHaveLength(2);
  });

  describe('takes no address of the page', () => {
    const originalPath = window.location.pathname;

    afterEach(() => {
      window.history.replaceState(null, '', originalPath);
    });

    it('holds none of fifty random addresses carrying tokens', () => {
      for (let i = 0; i < 50; i++) {
        const secret = Math.random().toString(36).slice(2, 12) + i;
        window.history.replaceState(
          null,
          '',
          `/results?token_hash=th${secret}&code=co${secret}&state=st${secret}#x${secret}`
        );

        const text = JSON.stringify(collectSupportContext({ errorStatus: 500 }, fullSources()));

        expect(text).not.toContain(secret);
        expect(text).not.toContain('token_hash');
      }
    });
  });
});
