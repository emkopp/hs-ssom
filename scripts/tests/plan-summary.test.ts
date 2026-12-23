// What a public log may say about a plan: resource addresses, actions, attribute names, and
// counts. Never a value. All values here are made up.
import { describe, expect, it } from 'vitest';
import { summarizePlan } from '../plan-summary.ts';

const PRIVATE = [
  'ABCDEFGHIJKLM1', // an ID
  'made-up-web-bucket', // a bucket name
  'd1234abcd.cloudfront.net', // an assigned address
  'arn:aws:iam::123456789012:role/made-up', // an ARN
  'someone@example.invalid', // an email
  // an ARN that ends in a unique part
  'arn:aws:sns:us-east-2:123456789012:made-up-alerts:11111111-2222-3333-4444-555555555555',
];
const [id, bucket, address, arn, email, subscription] = PRIVATE as [
  string,
  string,
  string,
  string,
  string,
  string,
];

interface Change {
  actions: string[];
  before?: unknown;
  after?: unknown;
  after_unknown?: unknown;
  before_sensitive?: unknown;
  after_sensitive?: unknown;
  replace_paths?: unknown[];
  importing?: unknown;
}
const resource = (name: string, change: Change, extra: Record<string, unknown> = {}) => ({
  address: name,
  type: 'aws_x',
  mode: 'managed',
  ...extra,
  change,
});
const plan = (changes: unknown[], extra: Record<string, unknown> = {}) => ({
  format_version: '1.2',
  resource_changes: changes,
  ...extra,
});

const everything = () =>
  plan(
    [
      resource('module.web.aws_s3_bucket.web', {
        actions: ['update'],
        before: { id: bucket, arn, tags: { [email]: id }, unchanged: address },
        after: { id: bucket, tags: { [email]: 'new' }, unchanged: address },
        after_unknown: { arn: true },
      }),
      resource('module.web.aws_cloudfront_distribution.web', {
        actions: ['delete', 'create'],
        before: { id, domain_name: address, comment: email },
        after: { domain_name: address, comment: bucket },
        after_unknown: { id: true },
        replace_paths: [['comment']],
      }),
      resource('module.auth.aws_cognito_user_pool.this', {
        actions: ['delete'],
        before: { id, arn, email },
        after: null,
      }),
      resource('module.monitoring.aws_sns_topic_subscription.email', {
        actions: ['update'],
        before: { id: subscription, arn: subscription, endpoint: email },
        after: { id: subscription, arn: subscription, endpoint: 'other@example.invalid' },
      }),
      resource('module.api.aws_lambda_function.new', {
        actions: ['create'],
        before: null,
        after: { role: arn, description: email },
        after_unknown: { arn: true },
      }),
    ],
    {
      output_changes: {
        web_bucket: { actions: ['update'], before: bucket, after: 'other-made-up-bucket' },
        same: { actions: ['no-op'], before: address, after: address },
      },
      resource_drift: [
        resource('module.web.aws_s3_bucket.web', {
          actions: ['update'],
          before: { arn },
          after: { arn: `${arn}-2` },
        }),
      ],
      variables: { alert_email: { value: email } },
      prior_state: { values: { outputs: { x: { value: id } } } },
    },
  );

describe('the public summary of a plan', () => {
  const text = () => summarizePlan(everything()).join('\n');

  it('prints no value: no ID, bucket name, address, ARN, or email', () => {
    for (const value of [...PRIVATE, 'other-made-up-bucket']) expect(text()).not.toContain(value);
  });

  it('names every changed resource, what happens to it, and which attributes change', () => {
    const lines = summarizePlan(everything());
    expect(lines).toContain('  update   module.web.aws_s3_bucket.web');
    expect(lines).toContain('             attributes: arn, tags');
    expect(lines).toContain('  create   module.api.aws_lambda_function.new');
    expect(text()).toContain('web_bucket');
    expect(text()).not.toMatch(/\bsame\b/);
    expect(text()).toContain('Changed outside OpenTofu');
  });

  it('shows a destroy and a replacement, with what forces the replacement', () => {
    const lines = summarizePlan(everything());
    expect(lines).toContain('  destroy  module.auth.aws_cognito_user_pool.this');
    const at = lines.indexOf('  replace  module.web.aws_cloudfront_distribution.web');
    expect(at).toBeGreaterThan(-1);
    expect(lines[at + 1]).toBe('             attributes: comment, id');
    expect(lines[at + 2]).toBe('             forces replacement: comment');
  });

  it('counts as OpenTofu does: a replacement adds one and destroys one', () => {
    expect(summarizePlan(everything()).at(-1)).toBe(
      'Plan: 2 to add, 2 to change, 2 to destroy, 0 to import, 0 to move, 0 to forget.',
    );
  });

  it('shows moves, imports, and resources dropped from state', () => {
    const lines = summarizePlan(
      plan([
        resource(
          'aws_x.new_name',
          { actions: ['no-op'], before: { id }, after: { id } },
          { previous_address: 'aws_x.old_name' },
        ),
        resource('aws_x.imported', {
          actions: ['no-op'],
          before: { id },
          after: { id },
          importing: { id },
        }),
        resource('aws_x.dropped', { actions: ['forget'], before: { id }, after: null }),
        resource('aws_x.swapped', { actions: ['create', 'forget'], before: { id }, after: {} }),
        resource('aws_x.untouched', { actions: ['no-op'], before: { id }, after: { id } }),
      ]),
    ).join('\n');
    expect(lines).toContain('  move     aws_x.old_name -> aws_x.new_name');
    expect(lines).toContain('  import   aws_x.imported');
    expect(lines).toContain('  forget   aws_x.dropped');
    expect(lines).toContain('  replace  aws_x.swapped');
    expect(lines).not.toContain('untouched');
    expect(lines).not.toContain(id);
    expect(lines).toContain(
      'Plan: 1 to add, 0 to change, 0 to destroy, 1 to import, 1 to move, 2 to forget.',
    );
  });

  it('hides a key in an address that looks private, and keeps the address', () => {
    const lines = summarizePlan(
      plan([
        resource(`aws_x.a["${email}"]`, { actions: ['delete'] }),
        resource('aws_x.b["GET /api/notes/{noteId}"]', { actions: ['delete'] }),
        resource(`aws_x.c["${arn}"]`, { actions: ['delete'] }),
      ]),
    ).join('\n');
    expect(lines).toContain('  destroy  aws_x.a["(hidden)"]');
    expect(lines).toContain('  destroy  aws_x.b["GET /api/notes/{noteId}"]');
    expect(lines).toContain('  destroy  aws_x.c["(hidden)"]');
    expect(lines).not.toContain(email);
    expect(lines).not.toContain(arn);
  });

  it('shows what was changed outside OpenTofu even when nothing is planned', () => {
    const lines = summarizePlan(
      plan([], {
        resource_drift: [
          resource('aws_x.edited', {
            actions: ['update'],
            before: { name: bucket },
            after: { name: id },
          }),
          resource('aws_x.removed', { actions: ['delete'], before: { id }, after: null }),
        ],
      }),
    );
    expect(lines).toEqual([
      'Changed outside OpenTofu (found while planning):',
      '  update   aws_x.edited',
      '             attributes: name',
      '  destroy  aws_x.removed',
      '',
      'No changes.',
    ]);
  });

  it('marks the old copy that a replacement left behind', () => {
    const lines = summarizePlan(
      plan([resource('aws_x.a', { actions: ['delete'] }, { deposed: '0a1b2c3d' })]),
    );
    expect(lines).toContain('  destroy  aws_x.a (old copy)');
  });

  it('says when nothing changes', () => {
    expect(summarizePlan(plan([]))).toEqual(['No changes.']);
  });

  // Saying less is safe for values but not for an approval, so it fails instead.
  it.each([
    ['not a plan', {}],
    ['an errored plan', plan([], { errored: true })],
    ['no list of changes', { format_version: '1.2' }],
    ['an unknown action', plan([resource('aws_x.a', { actions: ['explode'] })])],
    ['a change without actions', plan([{ address: 'aws_x.a', change: {} }])],
    [
      'an unknown action on an output',
      plan([], { output_changes: { o: { actions: ['explode'] } } }),
    ],
    ['a newer format', { format_version: '2.0', resource_changes: [] }],
    ['a format that is not a version', { format_version: '1', resource_changes: [] }],
    ['drift that is not a list', plan([], { resource_drift: {} })],
    ['outputs that are not a map', plan([], { output_changes: [] })],
  ])('fails on %s', (_, input) => {
    expect(() => summarizePlan(input)).toThrow('not a complete plan');
  });
});
