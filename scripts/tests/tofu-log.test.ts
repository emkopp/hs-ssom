// The wrapper through which the workflows run OpenTofu: their logs are public. The messages
// here copy the shape of OpenTofu's "-json" output, with made-up values only.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runTofu, type Runner } from '../tofu-log.ts';

const PRIVATE = [
  'ABCDEFGHIJKLM1',
  'made-up-web-bucket',
  'd1234abcd.cloudfront.net',
  'arn:aws:iam::123456789012:role/made-up',
  'someone@example.invalid',
];
const [id, bucket, address, arn, email] = PRIVATE as [string, string, string, string, string];

const hook = (type: string, action: string, extra = {}) =>
  JSON.stringify({
    '@message': `aws_x.a: ${type} [id=${id}]`,
    type,
    hook: { resource: { addr: 'aws_x.a' }, action, id_key: 'id', id_value: id, ...extra },
  });
const diagnostic = (summary: string, detail = '', severity = 'error') =>
  JSON.stringify({
    '@message': `${severity}: ${summary}`,
    type: 'diagnostic',
    diagnostic: {
      severity,
      summary,
      detail,
      address: 'module.web.aws_s3_bucket.web',
      range: { filename: '../../modules/web/main.tf', start: { line: 5 } },
      snippet: { code: `bucket = "${bucket}"` },
    },
  });

interface Fake {
  calls: string[][];
  run: Runner;
}
/** A stand-in for "tofu": each call takes the next answer. */
function fake(...answers: { lines?: string[]; errors?: string[]; status?: number }[]): Fake {
  const calls: string[][] = [];
  return {
    calls,
    async run(args, onLine) {
      const answer = answers[calls.length] ?? {};
      calls.push(args);
      for (const line of answer.lines ?? []) onLine(line, 'stdout');
      for (const line of answer.errors ?? []) onLine(line, 'stderr');
      return answer.status ?? 0;
    },
  };
}
async function run(args: string[], tofu: Fake) {
  const lines: string[] = [];
  const status = await runTofu(args, { run: tofu.run, log: (line) => lines.push(line) });
  return { status, text: lines.join('\n') };
}
const expectNothingPrivate = (text: string) => {
  for (const value of PRIVATE) expect(text).not.toContain(value);
};

const planJson = JSON.stringify({
  format_version: '1.2',
  resource_changes: [
    { address: 'aws_x.a', change: { actions: ['delete'], before: { id, arn, email } } },
  ],
});

// OpenTofu quotes a resource's ID wherever it names the resource.
describe('an ID that is a long ARN', () => {
  const subscription =
    'arn:aws:sns:us-east-2:123456789012:made-up-alerts:11111111-2222-3333-4444-555555555555';
  const resource = { addr: 'module.monitoring.aws_sns_topic_subscription.email' };
  const about = (type: string) =>
    JSON.stringify({
      '@message': `${resource.addr}: Refreshing state... [id=${subscription}]`,
      type,
      hook: { resource, action: 'update', id_key: 'id', id_value: subscription },
    });
  const lines = [
    about('refresh_start'),
    about('refresh_complete'),
    about('apply_start'),
    about('apply_complete'),
    about('apply_errored'),
    diagnostic(`deleting SNS Topic Subscription (${subscription}): no`, subscription),
    diagnostic(subscription, subscription, 'warning'),
  ];
  const saved = JSON.stringify({
    format_version: '1.2',
    resource_changes: [
      {
        address: resource.addr,
        change: {
          actions: ['delete', 'create'],
          before: { id: subscription, arn: subscription },
          after: {},
        },
      },
    ],
  });

  it.each([
    ['a plan', ['plan'], [{ lines: [about('refresh_start')] }, { lines: [saved] }]],
    ['a failed plan', ['plan'], [{ lines, errors: [subscription], status: 1 }]],
    ['an apply', ['apply', 'release.tfplan'], [{ lines }]],
    ['a failed apply', ['apply', 'release.tfplan'], [{ lines, status: 1 }]],
    ['init', ['init'], [{ lines, errors: [subscription], status: 1 }]],
  ])('is not printed by %s', async (_, args, answers) => {
    const { text } = await run(args, fake(...answers));
    expect(text).not.toBe('');
    expect(text).not.toContain(subscription);
    expect(text).not.toContain('555555555555');
    expect(text).not.toContain('made-up-alerts');
  });
});

describe('plan', () => {
  const args = ['-chdir=infra/envs/dev', 'plan', '-input=false', '-lock=false'];

  it('asks for JSON, saves the plan, and prints only its summary', async () => {
    const tofu = fake(
      { lines: [hook('refresh_start', 'read')], errors: [`${bucket} ${address}`] },
      { lines: [planJson] },
    );
    const { status, text } = await run(args, tofu);

    expect(status).toBe(0);
    expect(tofu.calls[0]).toEqual(expect.arrayContaining(['plan', '-json', '-lock=false']));
    const out = tofu.calls[0]!.find((a) => a.startsWith('-out='))!.slice(5);
    expect(tofu.calls[1]).toEqual(['-chdir=infra/envs/dev', 'show', '-json', out]);
    expect(text).toContain('destroy  aws_x.a');
    expect(text).toContain('1 to destroy');
    expectNothingPrivate(text);
  });

  it('keeps the plan where the caller asked, so that the same plan is applied', async () => {
    const tofu = fake({}, { lines: [planJson] });
    await run([...args, '-out=release.tfplan'], tofu);

    expect(tofu.calls[0]!.filter((a) => a.startsWith('-out='))).toEqual(['-out=release.tfplan']);
    expect(tofu.calls[1]!.at(-1)).toBe('release.tfplan');
  });

  // A saved plan holds private values, so one that nobody asked to keep does not stay.
  it('removes the plan it saved for itself, after the summary', async () => {
    let saved = '';
    let keptForSummary = false;
    const tofu = fake({}, { lines: [planJson] });
    const { status } = await run(args, {
      calls: tofu.calls,
      run(given, onLine) {
        const out = given.find((arg) => arg.startsWith('-out='));
        if (out) {
          saved = out.slice('-out='.length);
          writeFileSync(saved, 'made-up plan');
        } else {
          keptForSummary = existsSync(saved);
        }
        return tofu.run(given, onLine);
      },
    });

    expect(status).toBe(0);
    expect(keptForSummary).toBe(true);
    expect(existsSync(saved)).toBe(false);
    expect(existsSync(dirname(saved))).toBe(false);
  });

  // The parser's message quotes a short input whole.
  it('does not print what the parser says about a plan it cannot read', async () => {
    const short = 'Pa55-word';
    const { status, text } = await run(args, fake({}, { lines: [short] }));
    expect(status).not.toBe(0);
    expect(text).toContain('could not be summarised');
    expect(text).not.toContain(short);
  });

  it('fails when the plan cannot be summarised, and does not print it', async () => {
    for (const answer of [{ lines: [`not JSON ${arn}`] }, { errors: [arn], status: 1 }]) {
      const { status, text } = await run(args, fake({}, answer));
      expect(status).not.toBe(0);
      expect(text).toContain('could not be summarised');
      expectNothingPrivate(text);
    }
  });
});

describe('a failing command', () => {
  const failure = diagnostic(
    `reading S3 Bucket (${bucket}) policy: operation error S3: GetBucketPolicy, https response error StatusCode: 403, RequestID: ${id}, api error AccessDenied: User: ${arn} is not authorized to perform: s3:GetBucketPolicy on resource: ${address} ${email}`,
  );

  it('fails with the same status, and says what went wrong without any value', async () => {
    const tofu = fake({ lines: [failure], status: 1 });
    const { status, text } = await run(['-chdir=infra/envs/dev', 'plan'], tofu);

    expect(status).toBe(1);
    expect(tofu.calls).toHaveLength(1);
    expect(text).toContain('Error: reading S3 Bucket');
    expect(text).toContain('module.web.aws_s3_bucket.web');
    expect(text).toContain('../../modules/web/main.tf line 5');
    expect(text).toContain('S3 GetBucketPolicy');
    expect(text).toContain('AccessDenied');
    expect(text).toContain('403');
    expect(text).toContain('s3:GetBucketPolicy');
    expectNothingPrivate(text);
  });

  it('keeps OpenTofu’s own titles, such as the one the release looks for', async () => {
    const tofu = fake({ lines: [diagnostic('Saved plan is stale', arn)], status: 1 });
    const { text } = await run(['apply', 'release.tfplan'], tofu);
    expect(text).toContain('Error: Saved plan is stale');
    expectNothingPrivate(text);
  });

  it.each([
    `Invalid name ${bucket}`,
    `${email} was refused`,
    `Bucket ${address} missing`,
    `creating IAM Role ${id}`,
    arn,
  ])('withholds a title that may hold a value: %s', async (summary) => {
    const { text } = await run(['init'], fake({ lines: [diagnostic(summary)], status: 1 }));
    expect(text).toContain('Error:');
    expectNothingPrivate(text);
  });

  it('never prints text that is not one of OpenTofu’s messages', async () => {
    const lines = [`panic: ${arn}`, JSON.stringify({ '@level': 'error', '@message': email })];
    const { status, text } = await run(['init'], fake({ lines, errors: [bucket], status: 2 }));
    expect(status).toBe(2);
    expect(text).toContain('withheld');
    expectNothingPrivate(text);
  });
});

describe('a key in an address that looks private', () => {
  const addr = `aws_x.a["${email}"]`;
  const hidden = 'aws_x.a["(hidden)"]';

  it('is hidden on the lines about an error', async () => {
    const line = JSON.stringify({
      type: 'diagnostic',
      diagnostic: { severity: 'error', summary: 'Invalid expression', address: addr },
    });
    const { text } = await run(['init'], fake({ lines: [line], status: 1 }));
    expect(text).toContain(`resource: ${hidden}`);
    expect(text).not.toContain(email);
  });

  it('is hidden on the lines about an apply', async () => {
    const lines = ['apply_start', 'apply_progress', 'apply_complete', 'apply_errored'].map((type) =>
      JSON.stringify({ type, hook: { resource: { addr }, action: 'update' } }),
    );
    const { text } = await run(['apply', 'release.tfplan'], fake({ lines }));
    expect(text.split('\n')).toHaveLength(4);
    expect(text).toContain(`${hidden}: update started`);
    expect(text).not.toContain(email);
  });
});

describe('a tofu that cannot start', () => {
  it.each([
    ['init', ['init', `-backend-config=bucket=${bucket}`]],
    ['plan', ['plan']],
  ])('gives a fixed message for %s, not the error or the arguments', async (_, args) => {
    const lines: string[] = [];
    const status = await runTofu(args, {
      run: () => Promise.reject(new Error(`spawn tofu ENOENT ${args.join(' ')} ${arn}`)),
      log: (line) => lines.push(line),
    });
    expect(status).not.toBe(0);
    expect(lines).toContain('Could not run tofu.');
    expectNothingPrivate(lines.join('\n'));
  });
});

describe('apply and init', () => {
  it('says which resources changed and how many, and no IDs or outputs', async () => {
    const lines = [
      hook('apply_start', 'update'),
      hook('apply_progress', 'update', { elapsed_seconds: 10 }),
      hook('apply_complete', 'update', { elapsed_seconds: 12 }),
      hook('apply_errored', 'delete'),
      diagnostic('Argument is deprecated', arn, 'warning'),
      JSON.stringify({
        type: 'change_summary',
        changes: { add: 1, change: 2, remove: 3, import: 4, forget: 5, operation: 'apply' },
      }),
      JSON.stringify({ type: 'outputs', outputs: { web_bucket: { value: bucket } } }),
    ];
    const { status, text } = await run(['apply', 'release.tfplan'], fake({ lines }));

    expect(status).toBe(0);
    expect(text).toContain('aws_x.a: update started');
    expect(text).toContain('aws_x.a: update complete after 12s');
    expect(text).toContain('aws_x.a: delete failed');
    expect(text).toContain('Warning: Argument is deprecated');
    expect(text).toContain(
      'Apply complete! Resources: 1 added, 2 changed, 3 destroyed, 4 imported, 5 forgotten.',
    );
    expectNothingPrivate(text);
  });

  it('says that init worked, and nothing else', async () => {
    const lines = [JSON.stringify({ '@message': `Configured the backend ${bucket}` })];
    const { text } = await run(['init', '-backend-config=bucket=x'], fake({ lines }));
    expect(text).toBe('tofu init: ok');
  });

  it('runs no other command: its output would be printed as it is', async () => {
    const tofu = fake();
    await expect(run(['output', '-json'], tofu)).rejects.toThrow();
    expect(tofu.calls).toEqual([]);
  });
});

// Production's release keeps what applying said, in a file that only the private bucket gets
// (docs/specs/014-production, contracts/release.md "release").
describe('the full output, for a private file', () => {
  const apply = async (answer: Parameters<typeof fake>[0]) => {
    const folder = mkdtempSync(join(tmpdir(), 'full-'));
    try {
      const file = join(folder, 'apply.txt');
      const tofu = fake(answer);
      const result = await run([`--full-output=${file}`, 'apply', 'release.tfplan'], tofu);
      return { ...result, calls: tofu.calls, file: readFileSync(file, 'utf8') };
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };

  it('holds every message, what an error says, and lines that are not messages', async () => {
    const result = await apply({
      lines: [
        hook('apply_start', 'update'),
        diagnostic(`updating S3 Bucket (${bucket}): refused`, `denied for ${arn}`),
      ],
      errors: [`not a message ${email}`],
      status: 1,
    });

    expect(result.status).toBe(1);
    expect(result.file).toContain(`aws_x.a: apply_start [id=${id}]`);
    expect(result.file).toContain(`error: updating S3 Bucket (${bucket}): refused`);
    expect(result.file).toContain(`denied for ${arn}`);
    expect(result.file).toContain('module.web.aws_s3_bucket.web');
    expect(result.file).toContain(`not a message ${email}`);
    // The log is as without the file, and tofu is not given the switch.
    expectNothingPrivate(result.text);
    expect(result.calls).toEqual([['apply', '-json', 'release.tfplan']]);
  });

  it('is made even when tofu says nothing', async () => {
    expect((await apply({})).file).toBe('');
  });
});
