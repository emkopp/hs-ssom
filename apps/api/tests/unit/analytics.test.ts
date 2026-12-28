// The analytics job (docs/specs/009-daily-analytics-exports, contracts/analytics.md). Nothing
// here reaches AWS: the job's rules run against stand-ins for DynamoDB and the catalog, and
// the adapters against a stand-in SDK client.
import {
  DescribeExportCommand,
  ExportConflictException,
  ExportTableToPointInTimeCommand,
  ListExportsCommand,
  type DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import {
  AlreadyExistsException,
  BatchDeletePartitionCommand,
  CreatePartitionCommand,
  GetPartitionsCommand,
  GetTableCommand,
  UpdatePartitionCommand,
  type GlueClient,
} from '@aws-sdk/client-glue';
import { describe, expect, it } from 'vitest';
import {
  createAwsCatalog,
  createAwsExports,
  type Catalog,
  type CopiedTable,
  type Exports,
  type FoundExport,
} from '../../src/jobs/analytics/aws.ts';
import { createAnalyticsHandler } from '../../src/jobs/analytics/handler.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';

const NOW = new Date('2026-12-10T08:00:03Z');
const TODAY = '2026-12-10';
const BUCKET = 'example-analytics-bucket';
const context = { awsRequestId: 'run-1' };

const complete = (location: string, startedAt = NOW): FoundExport => ({
  status: 'COMPLETED',
  dataLocation: location,
  startedAt,
});

interface Setup {
  request?: Exports['request'];
  find?: Exports['find'];
  publish?: Catalog['publish'];
  removeBefore?: Catalog['removeBefore'];
}

function setup(overrides: Setup = {}) {
  const calls = {
    requested: [] as [CopiedTable, string][],
    published: [] as [CopiedTable, string, string][],
    removedBefore: [] as [CopiedTable, string][],
  };
  const metricLines: string[] = [];
  const logLines: string[] = [];
  const exports: Exports = {
    request:
      overrides.request ??
      (async (table, day) => {
        calls.requested.push([table, day]);
        return 'requested';
      }),
    find:
      overrides.find ?? (async (table, day) => [complete(`s3://${BUCKET}/${table}/${day}/data/`)]),
  };
  const catalog: Catalog = {
    publish:
      overrides.publish ??
      (async (table, day, location) => {
        calls.published.push([table, day, location]);
        return 'created';
      }),
    removeBefore:
      overrides.removeBefore ??
      (async (table, day) => {
        calls.removedBefore.push([table, day]);
        return 0;
      }),
  };
  const run = createAnalyticsHandler({
    exports,
    catalog,
    metrics: createMetrics({ environment: 'test', write: (line) => metricLines.push(line) }),
    now: () => NOW,
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'analytics', correlationId, write: (l) => logLines.push(l) }),
  });
  const failures = () =>
    metricLines.map(
      (line) => (JSON.parse(line) as { AnalyticsCopyFailure: number }).AnalyticsCopyFailure,
    );
  const logs = () => logLines.map((line) => JSON.parse(line) as Record<string, unknown>);
  return { run, calls, failures, logs, logText: () => logLines.join('\n') };
}

describe('input', () => {
  it.each([
    ['nothing', undefined],
    ['an unknown step', { step: 'export' }],
    ['an extra field', { step: 'start', table: 'notes' }],
    ['a day on start', { step: 'start', day: TODAY }],
    ['a badly written day', { step: 'finish', day: '10/12/2026' }],
    ['a date that does not exist', { step: 'finish', day: '2026-02-30' }],
    ['a day in the future', { step: 'finish', day: '2026-12-11' }],
  ])('refuses %s and does nothing', async (_name, event) => {
    const t = setup();
    expect(await t.run(event, context)).toEqual({ step: 'refused' });
    expect(t.calls).toEqual({ requested: [], published: [], removedBefore: [] });
    expect(t.failures()).toEqual([]);
    expect(t.logs().map((l) => l.event)).toEqual(['analytics.refused']);
  });
});

describe('start', () => {
  it('asks for an export of people and of courses, for today, and reports no metric', async () => {
    const t = setup();
    expect(await t.run({ step: 'start' }, context)).toEqual({ step: 'start' });
    expect(t.calls.requested.sort()).toEqual([
      ['courses', TODAY],
      ['people', TODAY],
    ]);
    expect(t.failures()).toEqual([]);
  });

  it('still asks for the other table when one request fails', async () => {
    const requested: string[] = [];
    const t = setup({
      request: async (table) => {
        if (table === 'people') throw new Error('unavailable');
        requested.push(table);
        return 'already-requested';
      },
    });
    await t.run({ step: 'start' }, context);
    expect(requested).toEqual(['courses']);
    const outcomes = t.logs().map((l) => [l.table, l.outcome]);
    expect(outcomes).toContainEqual(['people', 'failed']);
    expect(outcomes).toContainEqual(['courses', 'already-requested']);
  });
});

describe('finish', () => {
  it('publishes both complete copies and reports success', async () => {
    const t = setup();
    expect(await t.run({ step: 'finish' }, context)).toEqual({ step: 'finish', copied: true });
    expect(t.calls.published.sort()).toEqual([
      ['courses', TODAY, `s3://${BUCKET}/courses/${TODAY}/data/`],
      ['people', TODAY, `s3://${BUCKET}/people/${TODAY}/data/`],
    ]);
    expect(t.failures()).toEqual([0]);
  });

  it.each([
    ['still running', [{ ...complete('s3://x/'), status: 'IN_PROGRESS' as const }]],
    ['failed', [{ ...complete('s3://x/'), status: 'FAILED' as const }]],
    ['missing', []],
  ])(
    'reports failure, once, when an export is %s, and publishes nothing for it',
    async (_n, found) => {
      const t = setup({
        find: async (table, day) =>
          table === 'courses' ? found : [complete(`s3://${BUCKET}/${table}/${day}/data/`)],
      });
      expect(await t.run({ step: 'finish' }, context)).toEqual({ step: 'finish', copied: false });
      expect(t.calls.published.map(([table]) => table)).toEqual(['people']);
      expect(t.failures()).toEqual([1]);
      expect(t.logs()).toContainEqual(
        expect.objectContaining({
          event: 'analytics.publish',
          table: 'courses',
          outcome: 'not-complete',
        }),
      );
    },
  );

  it('reports failure when an export cannot be looked up or published', async () => {
    const lookUp = setup({ find: async () => Promise.reject(new Error('unavailable')) });
    await lookUp.run({ step: 'finish' }, context);
    expect(lookUp.failures()).toEqual([1]);

    const register = setup({ publish: async () => Promise.reject(new Error('unavailable')) });
    await register.run({ step: 'finish' }, context);
    expect(register.failures()).toEqual([1]);
  });

  it('uses the newest complete export when a day has several', async () => {
    const newest = new Date('2026-12-10T09:00:00Z');
    const t = setup({
      find: async (table) => [
        { ...complete(`s3://${BUCKET}/${table}/running/`, newest), status: 'IN_PROGRESS' },
        complete(`s3://${BUCKET}/${table}/second/`, new Date('2026-12-10T08:30:00Z')),
        complete(`s3://${BUCKET}/${table}/first/`, NOW),
      ],
    });
    await t.run({ step: 'finish' }, context);
    expect(t.calls.published.map(([, , location]) => location).sort()).toEqual([
      `s3://${BUCKET}/courses/second/`,
      `s3://${BUCKET}/people/second/`,
    ]);
  });

  it('uses the day it is given', async () => {
    const days: string[] = [];
    const t = setup({
      find: async (_table, day) => {
        days.push(day);
        return [];
      },
    });
    await t.run({ step: 'finish', day: '2026-11-02' }, context);
    expect(days).toEqual(['2026-11-02', '2026-11-02']);
    expect(t.failures()).toEqual([1]);
  });
});

describe('clean-up', () => {
  it('removes partitions more than 30 days before the run day, for both tables', async () => {
    const t = setup();
    await t.run({ step: 'finish' }, context);
    // 2026-12-10 minus 30 days: 2026-11-10 is kept, anything before it is removed.
    expect(t.calls.removedBefore.sort()).toEqual([
      ['courses', '2026-11-10'],
      ['people', '2026-11-10'],
    ]);
  });

  it('counts from the given day, across a month end', async () => {
    const t = setup();
    await t.run({ step: 'finish', day: '2026-03-01' }, context);
    expect(t.calls.removedBefore.map(([, day]) => day)).toEqual(['2026-01-30', '2026-01-30']);
  });

  it('does not turn a copied day into a failure when clean-up fails', async () => {
    const t = setup({ removeBefore: async () => Promise.reject(new Error('unavailable')) });
    expect(await t.run({ step: 'finish' }, context)).toEqual({ step: 'finish', copied: true });
    expect(t.failures()).toEqual([0]);
    expect(t.logs()).toContainEqual(
      expect.objectContaining({ event: 'analytics.cleanup', outcome: 'failed' }),
    );
  });
});

describe('logs', () => {
  it('hold no locations, bucket names, or error messages (FR-013)', async () => {
    const t = setup({
      request: async () => Promise.reject(new Error(`cannot write to ${BUCKET}`)),
      find: async (table) => [complete(`s3://${BUCKET}/exports/${table}/secret-export-id/data/`)],
    });
    await t.run({ step: 'start' }, context);
    await t.run({ step: 'finish' }, context);
    expect(t.logText()).not.toContain(BUCKET);
    expect(t.logText()).not.toContain('secret-export-id');
    expect(t.logs().every((l) => l.correlationId === 'run-1')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------
// Adapters, against a stand-in SDK client that answers by command.
// ---------------------------------------------------------------------------------------

type Answer = (command: object) => unknown;

function fakeClient(answer: Answer) {
  const sent: object[] = [];
  const client = {
    send: async (command: object) => {
      sent.push(command);
      return answer(command);
    },
  };
  return { sent, client };
}

const TABLE_ARNS = {
  people: 'arn:aws:dynamodb:us-east-2:000000000000:table/example-people',
  courses: 'arn:aws:dynamodb:us-east-2:000000000000:table/example-courses',
};

const conflict = () => new ExportConflictException({ message: 'conflict', $metadata: {} });

describe('DynamoDB exports', () => {
  const exportsWith = (answer: Answer) => {
    const fake = fakeClient(answer);
    const exports = createAwsExports({
      client: fake.client as unknown as Pick<DynamoDBClient, 'send'>,
      bucket: BUCKET,
      tableArns: TABLE_ARNS,
    });
    return { ...fake, exports };
  };

  it('asks for a full DynamoDB JSON export into the day folder, with a repeatable token', async () => {
    const t = exportsWith(() => ({}));
    expect(await t.exports.request('people', TODAY)).toBe('requested');
    const [command] = t.sent;
    expect(command).toBeInstanceOf(ExportTableToPointInTimeCommand);
    expect((command as ExportTableToPointInTimeCommand).input).toEqual({
      TableArn: TABLE_ARNS.people,
      S3Bucket: BUCKET,
      S3Prefix: `exports/people/${TODAY}`,
      S3SseAlgorithm: 'AES256',
      ExportFormat: 'DYNAMODB_JSON',
      ExportType: 'FULL_EXPORT',
      ClientToken: `people-${TODAY}`,
    });
  });

  it('treats a conflicting request as already requested, and passes other errors on', async () => {
    expect(
      await exportsWith(() => Promise.reject(conflict())).exports.request('people', TODAY),
    ).toBe('already-requested');
    await expect(
      exportsWith(() => Promise.reject(new Error('limit'))).exports.request('people', TODAY),
    ).rejects.toThrow('limit');
  });

  it("finds the day's exports, newest first, with their data folders", async () => {
    const arn = (id: string) => `${TABLE_ARNS.courses}/export/${id}`;
    const descriptions: Record<string, object> = {
      [arn('03-c')]: {
        ExportArn: arn('03-c'),
        ExportStatus: 'IN_PROGRESS',
        S3Prefix: `exports/courses/${TODAY}`,
        StartTime: new Date('2026-12-10T09:00:00Z'),
      },
      [arn('02-b')]: {
        ExportArn: arn('02-b'),
        ExportStatus: 'COMPLETED',
        S3Prefix: `exports/courses/${TODAY}`,
        StartTime: NOW,
      },
      [arn('01-a')]: {
        ExportArn: arn('01-a'),
        ExportStatus: 'COMPLETED',
        S3Prefix: 'exports/courses/2026-12-09',
        StartTime: new Date('2026-12-09T08:00:00Z'),
      },
    };
    const t = exportsWith((command) => {
      if (command instanceof ListExportsCommand) {
        expect(command.input).toEqual({ TableArn: TABLE_ARNS.courses, MaxResults: 25 });
        return {
          ExportSummaries: [arn('01-a'), arn('03-c'), arn('02-b')].map((ExportArn) => ({
            ExportArn,
          })),
        };
      }
      if (command instanceof DescribeExportCommand) {
        return { ExportDescription: descriptions[command.input.ExportArn ?? ''] };
      }
      throw new Error('unexpected command');
    });
    expect(await t.exports.find('courses', TODAY)).toEqual([
      {
        status: 'IN_PROGRESS',
        dataLocation: `s3://${BUCKET}/exports/courses/${TODAY}/AWSDynamoDB/03-c/data/`,
        startedAt: new Date('2026-12-10T09:00:00Z'),
      },
      {
        status: 'COMPLETED',
        dataLocation: `s3://${BUCKET}/exports/courses/${TODAY}/AWSDynamoDB/02-b/data/`,
        startedAt: NOW,
      },
    ]);
  });
});

describe('Glue catalog', () => {
  const storage = {
    Location: `s3://${BUCKET}/exports/people/`,
    InputFormat: 'org.apache.hadoop.mapred.TextInputFormat',
    Columns: [{ Name: 'line', Type: 'string' }],
  };

  const catalogWith = (answer: Answer) => {
    const fake = fakeClient(answer);
    const catalog = createAwsCatalog({
      client: fake.client as unknown as Pick<GlueClient, 'send'>,
      database: 'example_analytics',
    });
    return { ...fake, catalog };
  };

  const tableReply = (command: object) =>
    command instanceof GetTableCommand ? { Table: { StorageDescriptor: storage } } : {};

  it("creates the day's partition with the table's file description and its own location", async () => {
    const t = catalogWith(tableReply);
    expect(await t.catalog.publish('people', TODAY, 's3://b/day/data/')).toBe('created');
    expect((t.sent[0] as GetTableCommand).input).toEqual({
      DatabaseName: 'example_analytics',
      Name: 'people_items',
    });
    expect(t.sent[1]).toBeInstanceOf(CreatePartitionCommand);
    expect((t.sent[1] as CreatePartitionCommand).input).toEqual({
      DatabaseName: 'example_analytics',
      TableName: 'people_items',
      PartitionInput: {
        Values: [TODAY],
        StorageDescriptor: { ...storage, Location: 's3://b/day/data/' },
      },
    });
  });

  it('points an existing partition at the new location', async () => {
    const t = catalogWith((command) => {
      if (command instanceof CreatePartitionCommand) {
        return Promise.reject(new AlreadyExistsException({ message: 'exists', $metadata: {} }));
      }
      return tableReply(command);
    });
    expect(await t.catalog.publish('people', TODAY, 's3://b/day/data/')).toBe('updated');
    const update = t.sent[2] as UpdatePartitionCommand;
    expect(update).toBeInstanceOf(UpdatePartitionCommand);
    expect(update.input.PartitionValueList).toEqual([TODAY]);
    expect(update.input.PartitionInput?.StorageDescriptor?.Location).toBe('s3://b/day/data/');
  });

  it('removes every partition before the cutoff, across pages, 25 at a time', async () => {
    const days = Array.from({ length: 30 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
    const t = catalogWith((command) => {
      if (command instanceof GetPartitionsCommand) {
        expect(command.input.Expression).toBe("day < '2026-11-10'");
        return command.input.NextToken
          ? { Partitions: days.slice(20).map((day) => ({ Values: [day] })) }
          : { Partitions: days.slice(0, 20).map((day) => ({ Values: [day] })), NextToken: 'next' };
      }
      return {};
    });
    expect(await t.catalog.removeBefore('courses', '2026-11-10')).toBe(30);
    const deletes = t.sent.filter(
      (c) => c instanceof BatchDeletePartitionCommand,
    ) as BatchDeletePartitionCommand[];
    expect(deletes.map((c) => c.input.PartitionsToDelete?.length)).toEqual([25, 5]);
    expect(deletes[0]?.input.TableName).toBe('courses_items');
  });

  it('fails when a partition could not be removed', async () => {
    const t = catalogWith((command) =>
      command instanceof GetPartitionsCommand
        ? { Partitions: [{ Values: ['2026-10-01'] }] }
        : { Errors: [{ PartitionValues: ['2026-10-01'] }] },
    );
    await expect(t.catalog.removeBefore('people', '2026-11-10')).rejects.toThrow();
  });
});
