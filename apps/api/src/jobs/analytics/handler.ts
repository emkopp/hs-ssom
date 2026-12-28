// The analytics job (docs/specs/009-daily-analytics-exports, contracts/analytics.md).
//
// Two schedules run it each day:
//   {"step": "start"}   08:00 UTC  asks DynamoDB to export the people and courses tables
//   {"step": "finish"}  10:00 UTC  makes each complete export queryable as that day's copy,
//                                  then removes copies older than 30 days
//
// An export runs in the background for some minutes, which is why there are two steps.
// The job never reads table items or the copies. Every finish run reports the
// "AnalyticsCopyFailure" metric, 1 or 0, which the "analytics-copy" alarm watches.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GlueClient } from '@aws-sdk/client-glue';
import { z } from 'zod';
import { createLogger, currentTraceId, type Logger } from '../../lib/logger.ts';
import { createMetrics, type Metrics } from '../../lib/metrics.ts';
import {
  COPIED_TABLES,
  createAwsCatalog,
  createAwsExports,
  type Catalog,
  type CopiedTable,
  type Exports,
} from './aws.ts';

/** Copies older than this many days are removed (FR-012). */
export const KEEP_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC date of a moment, as YYYY-MM-DD. */
export const dayOf = (moment: Date) => moment.toISOString().slice(0, 10);

/** A real calendar date, written YYYY-MM-DD. */
const isRealDay = (day: string) => {
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && dayOf(parsed) === day;
};

const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDay);

export const inputSchema = z.discriminatedUnion('step', [
  z.strictObject({ step: z.literal('start') }),
  z.strictObject({ step: z.literal('finish'), day: daySchema.optional() }),
]);

export interface RunResult {
  step: 'start' | 'finish' | 'refused';
  /** Finish only: whether every table has a copy for the day. */
  copied?: boolean;
}

export interface AnalyticsOptions {
  exports: Exports;
  catalog: Catalog;
  metrics: Metrics;
  now?: () => Date;
  loggerFor?: (correlationId: string) => Logger;
}

const defaultLogger = (correlationId: string) =>
  createLogger({ functionName: 'analytics', correlationId, traceId: currentTraceId() });

export function createAnalyticsHandler(options: AnalyticsOptions) {
  const now = options.now ?? (() => new Date());
  const loggerFor = options.loggerFor ?? defaultLogger;

  async function start(logger: Logger, day: string): Promise<RunResult> {
    // Each table on its own, so one failure does not stop the other.
    await Promise.all(
      COPIED_TABLES.map(async (table) => {
        try {
          const outcome = await options.exports.request(table, day);
          logger.info('analytics.export', { step: 'start', table, day, outcome });
        } catch (error) {
          logger.error('analytics.export', { step: 'start', table, day, outcome: 'failed', error });
        }
      }),
    );
    return { step: 'start' };
  }

  async function publish(logger: Logger, table: CopiedTable, day: string): Promise<boolean> {
    try {
      const found = await options.exports.find(table, day);
      // Newest first: a retried day uses its latest complete export.
      const complete = found.find((one) => one.status === 'COMPLETED');
      if (!complete) {
        logger.warn('analytics.publish', {
          step: 'finish',
          table,
          day,
          outcome: 'not-complete',
          exportStatus: found[0]?.status ?? 'NONE',
        });
        return false;
      }
      await options.catalog.publish(table, day, complete.dataLocation);
      logger.info('analytics.publish', {
        step: 'finish',
        table,
        day,
        outcome: 'published',
        exportStatus: complete.status,
      });
      return true;
    } catch (error) {
      logger.error('analytics.publish', { step: 'finish', table, day, outcome: 'failed', error });
      return false;
    }
  }

  /** A clean-up failure is logged; it does not change whether the day was copied. */
  async function cleanUp(logger: Logger, table: CopiedTable, day: string): Promise<void> {
    const cutoff = dayOf(new Date(new Date(`${day}T00:00:00Z`).getTime() - KEEP_DAYS * DAY_MS));
    try {
      const count = await options.catalog.removeBefore(table, cutoff);
      logger.info('analytics.cleanup', { step: 'finish', table, outcome: 'removed', count });
    } catch (error) {
      logger.error('analytics.cleanup', { step: 'finish', table, outcome: 'failed', error });
    }
  }

  async function finish(logger: Logger, day: string): Promise<RunResult> {
    const published = await Promise.all(COPIED_TABLES.map((table) => publish(logger, table, day)));
    const copied = published.every(Boolean);
    options.metrics.analyticsCopyResult(!copied);
    await Promise.all(COPIED_TABLES.map((table) => cleanUp(logger, table, day)));
    return { step: 'finish', copied };
  }

  /** Never throws, so the schedule never retries a run that already reported. */
  return async (event: unknown, context: { awsRequestId: string }): Promise<RunResult> => {
    const logger = loggerFor(context.awsRequestId);
    const today = dayOf(now());
    const input = inputSchema.safeParse(event);
    // A day in the future has no export yet, and is refused rather than reported missing.
    if (!input.success || (input.data.step === 'finish' && (input.data.day ?? today) > today)) {
      logger.warn('analytics.refused', { outcome: 'refused' });
      return { step: 'refused' };
    }
    if (input.data.step === 'start') return start(logger, today);
    return finish(logger, input.data.day ?? today);
  };
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} environment variable is required.`);
  return value;
}

let cached: ReturnType<typeof createAnalyticsHandler> | undefined;

/** The Lambda entry. Built on first use, so importing this file needs no environment. */
export const handler = (event: unknown, context: { awsRequestId: string }) => {
  cached ??= createAnalyticsHandler({
    exports: createAwsExports({
      client: new DynamoDBClient({}),
      bucket: requiredEnv('BUCKET_NAME'),
      tableArns: {
        people: requiredEnv('PEOPLE_TABLE_ARN'),
        courses: requiredEnv('COURSES_TABLE_ARN'),
      },
    }),
    catalog: createAwsCatalog({
      client: new GlueClient({}),
      database: requiredEnv('DATABASE_NAME'),
    }),
    metrics: createMetrics({ environment: requiredEnv('ENVIRONMENT') }),
  });
  return cached(event, context);
};
