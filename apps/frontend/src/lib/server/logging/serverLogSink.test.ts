/**
 * The server's logger sink: one JSON line per record, naming the project of the request being served when there is one, on the stream its level belongs to.
 *
 * @vitest-environment node
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServerLogSink, requestProject } from './serverLogSink';
import type { LogRecord } from '@openvaa/app-shared';

const getRequestEvent = vi.hoisted(() => vi.fn());

vi.mock('$app/server', () => ({ getRequestEvent }));

/** A record at the given level, with optional attributes. */
function record(level: LogRecord['level'] = 50, attributes?: Record<string, unknown>): LogRecord {
  const severityText = ({ 20: 'DEBUG', 30: 'INFO', 40: 'WARN', 50: 'ERROR' } as const)[level];
  return { level, severityText, time: 1, msg: 'Something failed', ...(attributes ? { attributes } : {}) };
}

/** A sink whose lines are recorded with their level. */
function recordingSink(projectOf: () => string | undefined) {
  const lines = new Array<{ line: string; level: number }>();
  const sink = createServerLogSink({ write: (line, level) => lines.push({ line, level }), projectOf });
  return { sink, lines };
}

afterEach(() => {
  getRequestEvent.mockReset();
});

describe('createServerLogSink', () => {
  it('writes the record as one line with the request project in its attributes', () => {
    const { sink, lines } = recordingSink(() => 'p1');
    sink(record(50, { route: 'active' }));
    expect(lines).toHaveLength(1);
    const [{ line }] = lines;
    expect(line.endsWith('\n')).toBe(true);
    expect(line.indexOf('\n')).toBe(line.length - 1);
    expect(JSON.parse(line)).toEqual({ ...record(50), attributes: { route: 'active', project: 'p1' } });
  });

  it('adds attributes holding only the project to a record that has none', () => {
    const { sink, lines } = recordingSink(() => 'p1');
    sink(record(30));
    expect(JSON.parse(lines[0].line).attributes).toEqual({ project: 'p1' });
  });

  it('writes no project outside a request', () => {
    const { sink, lines } = recordingSink(() => undefined);
    sink(record(50, { route: 'active' }));
    sink(record(30));
    const [withAttributes, without] = lines.map(({ line }) => JSON.parse(line));
    expect(withAttributes.attributes).toEqual({ route: 'active' });
    expect(without).not.toHaveProperty('attributes');
  });

  it('keeps the project a record already names', () => {
    const { sink, lines } = recordingSink(() => 'p1');
    sink(record(50, { project: 'p2' }));
    expect(JSON.parse(lines[0].line).attributes).toEqual({ project: 'p2' });
  });

  it('hands warnings and errors the error level and quieter records theirs', () => {
    const { sink, lines } = recordingSink(() => undefined);
    for (const level of [20, 30, 40, 50] as const) sink(record(level));
    expect(lines.map(({ level }) => level)).toEqual([20, 30, 40, 50]);
  });

  it('keeps the error of a record', () => {
    const { sink, lines } = recordingSink(() => 'p1');
    sink({ ...record(50), err: { type: 'Error', message: 'boom', stack: 'at x' } });
    expect(JSON.parse(lines[0].line).err).toEqual({ type: 'Error', message: 'boom', stack: 'at x' });
  });

  it('writes the line without a project when the project cannot be read', () => {
    const { sink, lines } = recordingSink(() => {
      throw new Error('no request');
    });
    sink(record(50, { route: 'active' }));
    expect(JSON.parse(lines[0].line).attributes).toEqual({ route: 'active' });
  });

  it('names each of two interleaved requests with its own project', async () => {
    const scope = new AsyncLocalStorage<string>();
    const { sink, lines } = recordingSink(() => scope.getStore());
    /** One request: waits, then logs. */
    async function serve(project: string, waits: number): Promise<void> {
      for (let i = 0; i < waits; i++) await Promise.resolve();
      sink(record(50, { served: project }));
    }
    await Promise.all([scope.run('p1', () => serve('p1', 3)), scope.run('p2', () => serve('p2', 1))]);
    const written = lines.map(({ line }) => JSON.parse(line).attributes);
    expect(written).toHaveLength(2);
    expect(written).toEqual(
      expect.arrayContaining([
        { served: 'p1', project: 'p1' },
        { served: 'p2', project: 'p2' }
      ])
    );
    expect(written[0]).toEqual({ served: 'p2', project: 'p2' });
  });
});

describe('requestProject', () => {
  it('answers undefined outside a request', () => {
    getRequestEvent.mockImplementation(() => {
      throw new Error('Can only read the current request event inside functions invoked during `handle`');
    });
    expect(requestProject()).toBeUndefined();
  });

  it("answers the request's project", () => {
    getRequestEvent.mockReturnValue({ locals: { projectId: 'p1' } });
    expect(requestProject()).toBe('p1');
  });

  it('answers undefined for a request with no project', () => {
    getRequestEvent.mockReturnValue({ locals: {} });
    expect(requestProject()).toBeUndefined();
  });
});
