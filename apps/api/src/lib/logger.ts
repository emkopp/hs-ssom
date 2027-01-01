// Structured logger: one JSON object per line (constitution V.2).
//
// Safety works by allow-list: only the fields named in LogFields are ever written, so a
// token, email, note, or request body passed in by mistake is dropped (FR-019). As a
// second layer, allowed text is redacted if it looks like a token or an email address.

export interface LogFields {
  method?: string;
  /** The route template, such as /api/notes/:noteId. Never the raw path or query. */
  route?: string;
  status?: number;
  durationMs?: number;
  dbDurationMs?: number;
  errorCode?: string;
  operation?: string;
  check?: string;
  outcome?: string;
  /** Why something was refused, as a fixed word. */
  reason?: string;
  /** The analytics job's step, table, and day (docs/specs/009-daily-analytics-exports). */
  step?: string;
  table?: string;
  day?: string;
  exportStatus?: string;
  count?: number;
  /** The ID of a class or year level, never its name (docs/specs/013-class-cleanup). */
  entryId?: string;
  /** The ID of a built class, never its title or notes (docs/specs/024-class-builder). */
  offeringId?: string;
  /** The class that people were copied from. */
  fromOfferingId?: string;
  /** A person's account ID, which is the only way a person is named in a log. */
  userId?: string;
  /** "teacher" or "student". */
  as?: string;
  /** How many people a copy added and left out. */
  added?: number;
  leftOut?: number;
  /** Only the error's name and stack frames are written, never its message. */
  error?: unknown;
}

export interface Logger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

export interface LoggerOptions {
  functionName: string;
  correlationId: string;
  traceId?: string | undefined;
  write?: (line: string) => void;
  now?: () => Date;
}

const ALLOWED_FIELDS = [
  'method',
  'route',
  'status',
  'durationMs',
  'dbDurationMs',
  'errorCode',
  'operation',
  'check',
  'outcome',
  'reason',
  'step',
  'table',
  'day',
  'exportStatus',
  'count',
  'entryId',
  'offeringId',
  'fromOfferingId',
  'userId',
  'as',
  'added',
  'leftOut',
] as const;

// Event names are fixed identifiers, so free text (which could hold data) is refused.
const EVENT_NAME = /^[a-z][a-z0-9_.-]{0,63}$/;
const SENSITIVE = [
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]*)?/, // JSON Web Token
  /\bbearer\s+\S+/i,
  /[^\s/@]+@[^\s/@]+\.[^\s/@]+/, // email address
];
const MAX_TEXT = 200;
const MAX_STACK_FRAMES = 10;

function clean(text: string): string {
  return SENSITIVE.some((pattern) => pattern.test(text)) ? '[redacted]' : text.slice(0, MAX_TEXT);
}

function describeError(error: unknown): { errorName: string; errorStack?: string } {
  if (!(error instanceof Error)) return { errorName: 'NonError' };
  const errorName = /^[A-Za-z0-9_.]{1,100}$/.test(error.name) ? error.name : 'Error';

  // A stack starts with "Name: message". The message may span lines, and one of them could
  // imitate a stack frame, so only the text after the whole message is considered.
  const stack = error.stack ?? '';
  let afterMessage = '';
  if (error.message === '') {
    afterMessage = stack;
  } else {
    const start = stack.indexOf(error.message);
    if (start >= 0) afterMessage = stack.slice(start + error.message.length);
  }
  const frames = afterMessage
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .slice(0, MAX_STACK_FRAMES)
    .map((line) => clean(line.trim()));

  return frames.length > 0 ? { errorName, errorStack: frames.join(' | ') } : { errorName };
}

export function createLogger(options: LoggerOptions): Logger {
  const write = options.write ?? ((line: string) => void process.stdout.write(line));
  const now = options.now ?? (() => new Date());

  function log(level: 'info' | 'warn' | 'error', event: string, fields: LogFields = {}): void {
    const entry: Record<string, string | number | boolean> = {
      time: now().toISOString(),
      level,
      function: options.functionName,
      correlationId: options.correlationId,
    };
    if (options.traceId) entry.traceId = options.traceId;
    entry.event = EVENT_NAME.test(event) ? event : 'invalid_event_name';

    for (const key of ALLOWED_FIELDS) {
      const value: unknown = fields[key];
      if (typeof value === 'string') entry[key] = clean(value);
      else if (typeof value === 'number' || typeof value === 'boolean') entry[key] = value;
    }
    if (fields.error !== undefined) Object.assign(entry, describeError(fields.error));

    write(`${JSON.stringify(entry)}\n`);
  }

  return {
    info: (event, fields) => log('info', event, fields),
    warn: (event, fields) => log('warn', event, fields),
    error: (event, fields) => log('error', event, fields),
  };
}

/** The X-Ray trace ID that Lambda provides for the current invocation, if tracing is on. */
export function currentTraceId(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return /Root=([^;]+)/.exec(env._X_AMZN_TRACE_ID ?? '')?.[1];
}
