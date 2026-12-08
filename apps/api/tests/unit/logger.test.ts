import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';

// Made-up sensitive values. None of them may ever appear in output.
const TOKEN = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJmYWtlLXVzZXIifQ.c2lnbmF0dXJl';
const EMAIL = 'someone@example.com';
const NOTE = 'my private note body';
const PASSWORD = 'hunter2-hunter2';
const SECRETS = [TOKEN, EMAIL, NOTE, PASSWORD];

function capture() {
  const lines: string[] = [];
  return { lines, write: (line: string) => void lines.push(line) };
}

function parse(line: string): Record<string, unknown> {
  return JSON.parse(line) as Record<string, unknown>;
}

describe('createLogger', () => {
  const options = {
    functionName: 'notes',
    correlationId: 'req-1',
    traceId: 'trace-1',
    now: () => new Date('2026-01-02T03:04:05.000Z'),
  };

  it('writes one JSON object per line with the standard fields', () => {
    const out = capture();
    createLogger({ ...options, write: out.write }).info('request.completed', {
      method: 'GET',
      route: '/api/notes',
      status: 200,
      durationMs: 12,
      dbDurationMs: 5,
    });

    expect(out.lines).toHaveLength(1);
    expect(out.lines[0]?.endsWith('\n')).toBe(true);
    expect(out.lines[0]?.trimEnd()).not.toContain('\n');
    expect(parse(out.lines[0]!)).toEqual({
      time: '2026-01-02T03:04:05.000Z',
      level: 'info',
      function: 'notes',
      correlationId: 'req-1',
      traceId: 'trace-1',
      event: 'request.completed',
      method: 'GET',
      route: '/api/notes',
      status: 200,
      durationMs: 12,
      dbDurationMs: 5,
    });
  });

  it('supports warn and error levels', () => {
    const out = capture();
    const logger = createLogger({ ...options, write: out.write });
    logger.warn('request.rejected');
    logger.error('request.failed');
    expect(out.lines.map((line) => parse(line).level)).toEqual(['warn', 'error']);
  });

  it('drops every field that is not on the allowed list', () => {
    const out = capture();
    const unsafe = {
      authorization: `Bearer ${TOKEN}`,
      Authorization: `Bearer ${TOKEN}`,
      token: TOKEN,
      email: EMAIL,
      body: { text: NOTE },
      requestBody: NOTE,
      text: NOTE,
      password: PASSWORD,
      headers: { authorization: TOKEN },
      status: 400,
    };
    createLogger({ ...options, write: out.write }).info('request.rejected', unsafe);

    for (const secret of SECRETS) expect(out.lines[0]).not.toContain(secret);
    expect(parse(out.lines[0]!).status).toBe(400);
    expect(out.lines[0]?.toLowerCase()).not.toContain('authorization');
  });

  it('redacts tokens and emails that arrive inside an allowed field', () => {
    const out = capture();
    createLogger({ ...options, write: out.write }).info('request.rejected', {
      route: `/reset/${EMAIL}`,
      errorCode: `Bearer ${TOKEN}`,
      method: TOKEN,
    });
    expect(out.lines[0]).not.toContain(EMAIL);
    expect(out.lines[0]).not.toContain(TOKEN);
  });

  it('drops allowed fields that are not plain strings, numbers, or booleans', () => {
    const out = capture();
    createLogger({ ...options, write: out.write }).info('request.completed', {
      route: { nested: NOTE } as unknown as string,
    });
    expect(out.lines[0]).not.toContain(NOTE);
  });

  it('refuses free text as an event name, so messages cannot carry data', () => {
    const out = capture();
    createLogger({ ...options, write: out.write }).info(`sign up for ${EMAIL}`);
    expect(out.lines[0]).not.toContain(EMAIL);
    expect(parse(out.lines[0]!).event).toBe('invalid_event_name');
  });

  it('logs an error by name and stack frames, never by message', () => {
    const out = capture();
    const error = new TypeError(`bad value: ${NOTE} for ${EMAIL}\nsecond line ${PASSWORD}`);
    createLogger({ ...options, write: out.write }).error('request.failed', { error });

    for (const secret of SECRETS) expect(out.lines[0]).not.toContain(secret);
    const entry = parse(out.lines[0]!);
    expect(entry.errorName).toBe('TypeError');
    expect(entry.errorStack).toEqual(expect.stringContaining('at '));
  });

  it('does not let a message line that looks like a stack frame through', () => {
    const out = capture();
    const error = new Error(`oops\n    at ${NOTE}`);
    createLogger({ ...options, write: out.write }).error('request.failed', { error });
    expect(out.lines[0]).not.toContain(NOTE);
  });

  it('leaves out the trace ID when there is none', () => {
    const out = capture();
    createLogger({ ...options, traceId: undefined, write: out.write }).info('probe.completed');
    expect(parse(out.lines[0]!)).not.toHaveProperty('traceId');
  });
});

describe('createMetrics', () => {
  const setup = () => {
    const out = capture();
    return {
      out,
      metrics: createMetrics({ environment: 'dev', write: out.write, now: () => 1000 }),
    };
  };

  // CloudWatch "embedded metric format": a log line that CloudWatch turns into a metric.
  const emf = (name: string, dimensions: string[]) => ({
    Timestamp: 1000,
    CloudWatchMetrics: [
      { Namespace: 'HsSsom', Dimensions: [dimensions], Metrics: [{ Name: name, Unit: 'Count' }] },
    ],
  });

  it('records a note operation failure by operation', () => {
    const { out, metrics } = setup();
    metrics.noteOperationFailure('add');
    expect(parse(out.lines[0]!)).toEqual({
      _aws: emf('NoteOperationFailure', ['Environment', 'Operation']),
      Environment: 'dev',
      Operation: 'add',
      NoteOperationFailure: 1,
    });
    expect(out.lines[0]?.endsWith('\n')).toBe(true);
  });

  it.each([true, false])('records a probe result (failed: %s) as 1 or 0', (failed) => {
    const { out, metrics } = setup();
    metrics.probeResult('auth-pages', failed);
    expect(parse(out.lines[0]!)).toEqual({
      _aws: emf('ProbeFailure', ['Environment', 'Check']),
      Environment: 'dev',
      Check: 'auth-pages',
      ProbeFailure: failed ? 1 : 0,
    });
  });

  it('records an expected sign-up refusal', () => {
    const { out, metrics } = setup();
    metrics.peopleOperationFailure();
    expect(parse(out.lines[0]!)).toEqual({
      _aws: emf('PeopleOperationFailure', ['Environment']),
      Environment: 'dev',
      PeopleOperationFailure: 1,
    });
  });
});
