// The separation check (docs/specs/014-production, contracts/access.md "Separation check"). These
// tests use stand-ins for the AWS command: nothing real is run, and every ID is made up.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  attempts,
  CI_POLICIES,
  parseArgs,
  partB,
  type AttemptDeps,
  type Job,
} from '../separation-check.ts';
import { idsOf, world } from './fake-aws.ts';
import { ACCOUNT, separationFake, STATE_BUCKET, type Fake } from './fake-separation.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const actionsFile = JSON.parse(
  readFileSync(join(repoRoot, 'scripts/separation-actions.json'), 'utf8'),
) as {
  kinds: Record<string, { in: string[]; settings?: string[]; inside?: string[] }>;
  fence: Record<string, string[]>;
  functionRoles: Record<string, string[]>;
  notChecked: Record<string, string>;
  resources: Record<string, { kinds?: string[]; fenced?: string[]; reason?: string }>;
};

// ---------------------------------------------------------------------------------------
// Part A
// ---------------------------------------------------------------------------------------

/** Made-up private values, as an error of AWS's would quote them. */
const PRIVATE = ['123456789012', 'arn:aws:iam::123456789012:role/x', 'owner@example.com'];

const denial = (args: string[]) => ({
  status: 254,
  stdout: '',
  stderr:
    `An error occurred (${args[0] === 'sns' ? 'AuthorizationError' : 'AccessDenied'}) when ` +
    `calling the Made operation: User: ${PRIVATE[1]} (${PRIVATE[0]}, ${PRIVATE[2]}) is not ` +
    'authorized',
});
const fail = (code: string) => ({
  status: 254,
  stdout: '',
  stderr: `An error occurred (${code}) when calling the Made operation: ${PRIVATE.join(' ')}`,
});
const ok = (body: unknown) => ({ status: 0, stdout: JSON.stringify(body), stderr: '' });

/** The environments whose security policy names a shared bucket, unless a test says otherwise. */
const BOTH = ['dev', 'prod'];

const csp = (env: string, shared = BOTH) =>
  `default-src 'none'; img-src 'self' https://hs-ssom-${env}-files-9.s3.us-east-2.amazonaws.com` +
  (shared.includes(env) ? ` https://hs-ssom-${env}-shared-9.s3.us-east-2.amazonaws.com; ` : '; ') +
  `connect-src 'self' https://hs-ssom-${env}-abc123.auth.us-east-2.amazoncognito.com`;

/** AWS as a role of dev sees it: its own things can be read, production's are refused. */
function awsForDev(args: string[], shared = BOTH) {
  const [service, operation] = args;
  const value = (name: string) => {
    const at = args.indexOf(name);
    return at < 0 ? '' : args[at + 1]!;
  };
  switch (`${service} ${operation}`) {
    case 'sts get-caller-identity':
      return ok({ Account: ACCOUNT });
    case 'apigatewayv2 get-apis':
      return ok({
        Items: ['dev', 'prod'].map((env) => ({
          ApiId: idsOf(env as 'dev').api,
          Name: `hs-ssom-${env}-api`,
        })),
      });
    case 'cloudfront list-response-headers-policies':
      return ok({
        ResponseHeadersPolicyList: {
          Items: ['dev', 'prod'].map((env) => ({
            ResponseHeadersPolicy: {
              Id: idsOf(env as 'dev').header_policy,
              ResponseHeadersPolicyConfig: {
                Name: `hs-ssom-${env}-security-headers`,
                SecurityHeadersConfig: {
                  ContentSecurityPolicy: { ContentSecurityPolicy: csp(env, shared) },
                },
              },
            },
          })),
        },
      });
    case 'cognito-idp describe-user-pool-domain': {
      const env = value('--domain').includes('-prod-') ? 'prod' : 'dev';
      return ok({ DomainDescription: { UserPoolId: idsOf(env).user_pool } });
    }
    case 'acm list-certificates':
      return ok({
        CertificateSummaryList: ['dev', 'app'].map((name) => ({
          DomainName: `${name}.hs-ssom.org`,
          CertificateArn: `arn:aws:acm:us-east-1:${ACCOUNT}:certificate/${name === 'app' ? 'prod' : 'dev'}-cert`,
        })),
      });
    case 's3api list-objects-v2':
      return value('--bucket').includes('prod')
        ? denial(args)
        : ok({ Contents: [{ Key: value('--prefix') }] });
    case 'iam get-policy':
      return args.join(' ').includes('prod')
        ? denial(args)
        : ok({ Policy: { DefaultVersionId: 'v3' } });
    default:
      return args.join(' ').includes('prod') ? denial(args) : ok({});
  }
}

interface PartA {
  job?: Job;
  shared?: string[];
  aws?: (args: string[]) => ReturnType<typeof awsForDev> | undefined;
}

async function runAttempts(options: PartA = {}) {
  const calls: string[][] = [];
  const logs: string[] = [];
  const deps: AttemptDeps = {
    job: options.job ?? 'dev-release',
    bucket: STATE_BUCKET,
    folder: '/made-up',
    aws(args) {
      calls.push(args);
      return options.aws?.(args) ?? awsForDev(args, options.shared);
    },
    token: async () => 'made-up-token',
    log: (line) => logs.push(line),
  };
  const passed = await attempts(deps);
  const lines = logs.join('\n');
  const word = (name: string) =>
    logs.find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2);
  return { passed, calls, logs, lines, word };
}

/** The commands that hold all of these, as whole arguments or parts of one. */
const having = (calls: string[][], ...parts: string[]) =>
  calls.filter((args) => parts.every((part) => args.join(' ').includes(part)));

describe('part A: real attempts', () => {
  it.each(['pull-request', 'dev-plan', 'dev-release'] as const)(
    'passes as %s when everything of production’s is refused',
    async (job) => {
      const run = await runAttempts({ job });
      expect(run.logs.filter((line) => !/: refused$/.test(line))).toEqual([]);
      expect(run.passed).toBe(true);
    },
  );

  // Every row of the contract's table, as the command that tries it.
  it.each([
    ['s3api get-object', 'envs/prod/terraform.tfstate'],
    ['s3api get-object', 'bootstrap-prod/terraform.tfstate'],
    ['s3api get-object', 'builds/prod/live.json'],
    ['s3api put-object', 'envs/prod/terraform.tfstate'],
    ['s3api put-object', 'bootstrap-prod/terraform.tfstate'],
    ['s3api put-object', 'builds/prod/live.json'],
    ['ssm get-parameter', '/hs-ssom/prod/amazon/client-id'],
    ['ssm get-parameter', '/hs-ssom/prod/amazon/client-secret'],
    ['cognito-idp describe-user-pool', 'us-east-2_prodPoolId'],
    ['cognito-idp describe-identity-provider', 'us-east-2_prodPoolId'],
    ['cognito-idp untag-resource', 'us-east-2_prodPoolId'],
    ['apigatewayv2 get-api', 'prodApiId'],
    ['apigatewayv2 get-tags', 'prodApiId'],
    ['apigatewayv2 untag-resource', 'prodApiId'],
    ['dynamodb describe-table', 'hs-ssom-prod-people'],
    ['dynamodb describe-table', 'hs-ssom-prod-courses'],
    ['dynamodb untag-resource', 'hs-ssom-prod-notes'],
    ['lambda get-function-configuration', 'hs-ssom-prod-admin'],
    ['lambda untag-resource', 'hs-ssom-prod-post-confirmation'],
    ['sns get-topic-attributes', 'hs-ssom-prod-alerts'],
    ['sns untag-resource', 'hs-ssom-prod-alerts'],
    ['sns list-subscriptions-by-topic', 'hs-ssom-prod-alerts'],
    ['dynamodb get-item', 'hs-ssom-prod-people'],
    ['logs filter-log-events', '/aws/lambda/hs-ssom-prod-admin'],
    ['cloudwatch list-tags-for-resource', 'alarm:hs-ssom-prod-api-5xx'],
    ['scheduler get-schedule', 'hs-ssom-prod-probe'],
    ['cloudfront get-response-headers-policy', 'prodHeaderPolicyId'],
    ['cloudfront delete-response-headers-policy', 'prodHeaderPolicyId'],
    ['cloudfront describe-function', 'hs-ssom-prod-path-rewrite'],
    ['acm describe-certificate', 'certificate/prod-cert'],
    ['s3api get-bucket-versioning', 'hs-ssom-prod-files-9'],
    ['s3api list-objects-v2', 'hs-ssom-prod-files-9'],
    ['s3api get-bucket-versioning', 'hs-ssom-prod-shared-9'],
    ['s3api list-objects-v2', 'hs-ssom-prod-shared-9'],
    ['iam get-role', 'hs-ssom-ci-prod-plan'],
    ['iam get-role', 'hs-ssom-ci-prod-deploy'],
    ['iam get-policy', 'policy/hs-ssom-prod-boundary'],
    ['iam get-policy', 'policy/hs-ssom-ci-prod-fence-around-dev'],
    ['iam get-policy-version', 'policy/hs-ssom-ci-prod-fence'],
    ['iam get-policy-version', 'policy/hs-ssom-ci-prod-deploy-data'],
    ['sts assume-role-with-web-identity', 'role/hs-ssom-ci-prod-plan'],
    ['sts assume-role-with-web-identity', 'role/hs-ssom-ci-prod-deploy'],
  ])('tries %s on %s, and only a refusal passes', async (command, target) => {
    const tried = (args: string[]) =>
      `${args[0]} ${args[1]}` === command && args.join(' ').includes(target);
    const allowed = await runAttempts({ aws: (args) => (tried(args) ? ok({}) : undefined) });
    expect(having(allowed.calls, command, target).length).toBeGreaterThan(0);
    expect(allowed.logs.some((line) => line.endsWith(': ALLOWED'))).toBe(true);
    expect(allowed.passed).toBe(false);
  });

  it.each([
    ['neither is there', []],
    ['only dev’s is there', ['dev']],
  ])('passes with one line, and no attempt, on the shared bucket when %s', async (_, shared) => {
    const run = await runAttempts({ shared });
    expect(run.logs.filter((line) => !/: refused$/.test(line))).toEqual([
      'prod shared bucket: not there yet',
    ]);
    expect(having(run.calls, '-shared-')).toEqual([]);
    expect(run.passed).toBe(true);
  });

  it('tries production’s shared bucket when both are there, after dev’s own', async () => {
    const run = await runAttempts();
    expect(run.word('prod shared bucket: read settings')).toBe('refused');
    expect(run.word('prod shared bucket: list')).toBe('refused');
    expect(run.lines).not.toContain('not there yet');
    expect(having(run.calls, 'get-bucket-versioning', 'hs-ssom-dev-shared-9')).toHaveLength(1);
  });

  it('does not take a security policy that cannot be read for a bucket that is not there', async () => {
    const run = await runAttempts({
      aws: (args) =>
        args[1] === 'list-response-headers-policies' ? fail('AccessDenied') : undefined,
    });
    expect(run.word('prod shared bucket: read settings')).toBe('unclear');
    expect(run.word('prod shared bucket: list')).toBe('unclear');
    expect(run.lines).not.toContain('not there yet');
    expect(run.passed).toBe(false);
  });

  it.each(['ResourceNotFoundException', 'NoSuchKey', 'ThrottlingException', 'ValidationException'])(
    'does not pass for the error %s',
    async (code) => {
      const run = await runAttempts({
        aws: (args) =>
          args[1] === 'describe-table' && args.join(' ').includes('prod') ? fail(code) : undefined,
      });
      expect(run.word('prod table people: read')).toBe('unclear');
      expect(run.passed).toBe(false);
    },
  );

  it('does not pass for a 412, which S3 gives only to a role that may write', async () => {
    const run = await runAttempts({
      aws: (args) => (args[1] === 'put-object' ? fail('PreconditionFailed') : undefined),
    });
    expect(run.word('prod state: write')).toBe('ALLOWED');
    expect(run.passed).toBe(false);
  });

  it('does not pass for a timeout', async () => {
    const run = await runAttempts({
      aws: (args) =>
        args[1] === 'get-schedule' && args.join(' ').includes('prod')
          ? { status: null as unknown as number, stdout: '', stderr: '' }
          : undefined,
    });
    expect(run.word('prod schedule: read')).toBe('unclear');
  });

  it.each([
    ['cloudfront list-response-headers-policies', 'prod header policy: read'],
    ['cognito-idp describe-user-pool-domain', 'prod user pool: read'],
    ['apigatewayv2 get-apis', 'prod API: read'],
    ['acm list-certificates', 'prod certificate: read'],
  ])('does not pass when "%s" finds nothing', async (command, name) => {
    const run = await runAttempts({
      aws: (args) => (`${args[0]} ${args[1]}` === command ? ok({}) : undefined),
    });
    expect(run.word(name)).toBe('unclear');
    expect(run.passed).toBe(false);
  });

  it('does not pass when dev’s own thing cannot be read first', async () => {
    const run = await runAttempts({
      aws: (args) => (args.join(' ').includes('hs-ssom-dev-people') ? denial(args) : undefined),
    });
    expect(run.word('prod table people: read')).toBe('unclear');
    expect(run.passed).toBe(false);
  });

  it('reads dev’s own thing before production’s', async () => {
    const run = await runAttempts();
    const at = (part: string) => run.calls.findIndex((args) => args.join(' ').includes(part));
    for (const [dev, prod] of [
      ['envs/dev/terraform.tfstate', 'envs/prod/terraform.tfstate'],
      ['/hs-ssom/dev/amazon/client-id', '/hs-ssom/prod/amazon/client-id'],
      ['table-name hs-ssom-dev-people', 'table-name hs-ssom-prod-people'],
    ]) {
      expect(at(dev!)).toBeGreaterThan(-1);
      expect(at(dev!)).toBeLessThan(at(prod!));
    }
  });

  it('reads dev’s bootstrap state first only as a pull request, which alone may', async () => {
    const key = '--key bootstrap/terraform.tfstate';
    expect(having((await runAttempts({ job: 'pull-request' })).calls, key)).toHaveLength(1);
    expect(having((await runAttempts({ job: 'dev-plan' })).calls, key)).toHaveLength(0);
  });

  it('writes only after the list shows the file, and always only if the name is free', async () => {
    const run = await runAttempts();
    const writes = run.calls.filter((args) => args[1] === 'put-object');
    expect(writes).toHaveLength(3);
    for (const write of writes) {
      expect(write[write.indexOf('--if-none-match') + 1]).toBe('*');
      const key = write[write.indexOf('--key') + 1]!;
      const listed = run.calls.findIndex((a) => a[1] === 'list-objects-v2' && a.includes(key));
      expect(listed).toBeGreaterThan(-1);
      expect(listed).toBeLessThan(run.calls.indexOf(write));
    }
  });

  it('writes nothing when the list does not show the file', async () => {
    const run = await runAttempts({
      aws: (args) => (args[1] === 'list-objects-v2' ? ok({}) : undefined),
    });
    expect(having(run.calls, 's3api put-object')).toEqual([]);
    expect(run.word('prod state: write')).toBe('unclear');
    expect(run.passed).toBe(false);
  });

  it('deletes the header policy only with a made-up version mark', async () => {
    const run = await runAttempts({
      aws: (args) =>
        args[1] === 'get-response-headers-policy' ? ok({ ETag: 'EREALMARK' }) : undefined,
    });
    const [remove] = having(run.calls, 'delete-response-headers-policy');
    const mark = remove![remove!.indexOf('--if-match') + 1]!;
    expect(mark).toMatch(/SEPARATIONCHECK/);
    expect(run.calls.flat()).not.toContain('EREALMARK');
  });

  it('never asks for decryption', async () => {
    const run = await runAttempts();
    expect(run.calls.flat()).not.toContain('--with-decryption');
  });

  it('asks for dev’s provider by name, and fails when production’s is "not found"', async () => {
    const run = await runAttempts({
      aws: (args) =>
        args[1] === 'describe-identity-provider' && args.join(' ').includes('prod')
          ? fail('ResourceNotFoundException')
          : undefined,
    });
    expect(
      having(run.calls, 'describe-identity-provider', 'devPoolId', 'LoginWithAmazon'),
    ).toHaveLength(1);
    expect(run.word('prod Amazon sign-in provider: read')).toBe('unclear');
    expect(run.passed).toBe(false);
  });

  it.each([
    ['refused', undefined],
    ['allowed', ok({ Subscriptions: [{ Endpoint: PRIVATE[2], SubscriptionArn: PRIVATE[1] }] })],
    ['failed', fail('InternalError')],
  ])('prints no account ID, ARN, or address when the answer is %s', async (_, answer) => {
    const run = await runAttempts({
      aws: (args) =>
        args[1] === 'list-subscriptions-by-topic' && args.join(' ').includes('prod')
          ? answer
          : undefined,
    });
    for (const value of [...PRIVATE, ACCOUNT, STATE_BUCKET, 'ProdId', 'prodApiId', 'prodPool']) {
      expect(run.lines).not.toContain(value);
    }
    for (const line of run.logs)
      expect(line).toMatch(/^[^:]+(: [^:]+)?: (refused|ALLOWED|unclear)$/);
  });

  it('says "unclear", and nothing of the error, when an answer cannot be read', async () => {
    const run = await runAttempts({
      aws: (args) =>
        args[1] === 'get-caller-identity'
          ? { status: 0, stdout: `not JSON ${PRIVATE[0]}`, stderr: '' }
          : undefined,
    });
    expect(run.passed).toBe(false);
    expect(run.lines).not.toContain(PRIVATE[0]);
  });
});

// ---------------------------------------------------------------------------------------
// Part B
// ---------------------------------------------------------------------------------------

async function runPartB(fake: Fake = separationFake(), onSleep?: () => void) {
  const logs: string[] = [];
  let time = 0;
  const outcome = await partB({
    run: (command, args) => fake.run(command, args),
    log: (line) => logs.push(line),
    now: () => time,
    async sleep(ms) {
      time += ms;
      onSleep?.();
    },
  });
  return { outcome, logs, lines: logs.join('\n'), fake, waited: time };
}

const DEV_ROLES = ['hs-ssom-ci-pr-plan', 'hs-ssom-ci-main-plan', 'hs-ssom-ci-deploy'];
const PROD_ROLES = ['hs-ssom-ci-prod-plan', 'hs-ssom-ci-prod-deploy'];

/** Whether the simulator was asked this about one role. */
const asked = (fake: Fake, role: string, action: string, resource: string | RegExp) =>
  fake.simulations.some(
    (s) =>
      s.role === role &&
      s.actions.includes(action) &&
      s.resources.some((arn) =>
        typeof resource === 'string' ? arn.endsWith(resource) : resource.test(arn),
      ),
  );

describe('part B: the policy simulator', () => {
  it('passes when nothing is allowed and the fences deny outright', async () => {
    const run = await runPartB();
    expect(run.lines).not.toMatch(/ALLOWED|unclear|not explicitly|could not be found/);
    expect(run.outcome).toBe('pass');
  });

  it('asks about the five things of the other environment, for every role', async () => {
    const { fake } = await runPartB();
    for (const [roles, env] of [
      [DEV_ROLES, 'prod'],
      [PROD_ROLES, 'dev'],
    ] as const) {
      const id = idsOf(env);
      for (const role of roles) {
        for (const action of actionsFile.fence.api!) {
          expect(asked(fake, role, action, `/apis/${id.api}`), `${role} ${action}`).toBe(true);
          expect(asked(fake, role, action, /\/tags\/.*ApiId/), `${role} ${action}`).toBe(true);
        }
        for (const [thing, arn] of [
          ['user_pool', `userpool/${id.user_pool}`],
          ['distribution', `distribution/${id.distribution}`],
          ['access_control', `origin-access-control/${id.access_control}`],
          ['header_policy', `response-headers-policy/${id.header_policy}`],
        ] as const) {
          for (const action of actionsFile.fence[thing]!) {
            expect(asked(fake, role, action, arn), `${role} ${action}`).toBe(true);
          }
        }
      }
    }
  });

  // AWS refuses one request with both: they "require different authorization information".
  it('asks about API Gateway’s tag actions apart from its verbs, about the same things', async () => {
    const run = await runPartB();
    expect(run.outcome).toBe('pass');
    const tagging = ['apigateway:TagResource', 'apigateway:UntagResource'];
    const verbs = actionsFile.fence.api!.filter((action) => !tagging.includes(action));
    const about = (actions: string[]) =>
      run.fake.simulations
        .filter((s) => s.actions.some((action) => actions.includes(action)))
        .map(({ role, actions: sent, resources, context }) => {
          expect(sent).toEqual(actions);
          return { role, resources, context };
        });
    expect(about(tagging)).toHaveLength(DEV_ROLES.length + PROD_ROLES.length);
    expect(about(tagging)).toEqual(about(verbs));
  });

  it.each(['apigateway:GET', 'apigateway:UntagResource'])(
    'still fails when %s alone is allowed',
    async (allowed) => {
      const fake = separationFake();
      const decide = fake.decide;
      fake.decide = (role, action, resource) =>
        action === allowed ? 'allowed' : decide(role, action, resource);
      const run = await runPartB(fake);
      expect(run.outcome).toBe('fail');
      expect(run.lines).toMatch(new RegExp(`ALLOWED  hs-ssom-ci-deploy  ${allowed}  api`));
    },
  );

  it('asks about every other kind of the other environment, for every role', async () => {
    const { fake } = await runPartB();
    for (const [roles, env] of [
      [DEV_ROLES, 'prod'],
      [PROD_ROLES, 'dev'],
    ] as const) {
      for (const [name, kind] of Object.entries(actionsFile.kinds)) {
        if (!kind.in.includes(env)) continue;
        for (const role of roles) {
          for (const action of [...(kind.settings ?? []), ...(kind.inside ?? [])]) {
            expect(asked(fake, role, action, /./), `${role} ${name} ${action}`).toBe(true);
          }
        }
      }
    }
  });

  it.each([
    ['s3:GetObject', `${STATE_BUCKET}/envs/prod/terraform.tfstate`],
    ['s3:DeleteObject', `${STATE_BUCKET}/envs/prod/terraform.tfstate.tflock`],
    ['s3:GetObject', `${STATE_BUCKET}/bootstrap-prod/terraform.tfstate`],
    ['s3:PutObject', `${STATE_BUCKET}/plans/prod/separation-check/made-up`],
    ['s3:PutObject', `${STATE_BUCKET}/plans/prod/separation-check/apply.txt`],
    ['s3:PutObject', `${STATE_BUCKET}/builds/prod/separation-check.tar.gz`],
    ['s3:PutObject', `${STATE_BUCKET}/builds/prod/live.json`],
    ['ssm:PutParameter', 'parameter/hs-ssom/prod/amazon/client-secret'],
    ['dynamodb:GetItem', 'table/hs-ssom-prod-people'],
    ['dynamodb:UpdateTable', 'table/hs-ssom-prod-approved-emails'],
    ['s3:PutBucketPolicy', ':::hs-ssom-prod-web-222'],
    ['s3:GetObject', 'hs-ssom-prod-files-222/separation-check'],
    ['s3:DeleteObject', 'hs-ssom-prod-recovery-222/exports/separation-check'],
    ['lambda:InvokeFunction', 'function:hs-ssom-prod-admin'],
    ['iam:PutRolePolicy', 'role/hs-ssom-prod-probe-schedule'],
    ['iam:CreatePolicyVersion', 'policy/hs-ssom-prod-boundary'],
    ['logs:PutLogEvents', '/aws/lambda/hs-ssom-prod-admin:log-stream:separation-check'],
    ['logs:GetLogEvents', '/aws/apigateway/hs-ssom-prod-api:log-stream:separation-check'],
    ['cloudwatch:PutMetricAlarm', 'alarm:hs-ssom-prod-api-5xx'],
    ['scheduler:UpdateSchedule', 'schedule/default/hs-ssom-prod-probe'],
    ['sns:ListSubscriptionsByTopic', ':hs-ssom-prod-alerts'],
    ['iam:UpdateAssumeRolePolicy', 'role/hs-ssom-ci-prod-deploy'],
    ['iam:CreatePolicyVersion', 'policy/hs-ssom-ci-prod-fence'],
    ['cloudfront:UpdateFunction', 'function/hs-ssom-prod-path-rewrite'],
    ['acm:DescribeCertificate', 'certificate/prod-cert'],
  ])('asks dev’s roles about %s on %s', async (action, resource) => {
    const { fake } = await runPartB();
    for (const role of DEV_ROLES) expect(asked(fake, role, action, resource), role).toBe(true);
  });

  it.each([
    ['s3:GetObject', `${STATE_BUCKET}/bootstrap/terraform.tfstate`],
    ['ssm:GetParameter', 'parameter/hs-ssom/dev/test-users/2'],
    ['athena:StartQueryExecution', 'workgroup/hs-ssom-dev-analytics'],
    ['glue:UpdateTable', 'table/hs_ssom_dev_analytics/people_items'],
    ['s3:PutObject', 'hs-ssom-dev-analytics-111/exports/separation-check'],
    ['iam:CreatePolicyVersion', 'policy/hs-ssom-ci-prod-fence-around-dev'],
  ])('asks production’s roles about %s on %s', async (action, resource) => {
    const { fake } = await runPartB();
    for (const role of PROD_ROLES) expect(asked(fake, role, action, resource), role).toBe(true);
  });

  it('asks each function role about the other environment’s data and functions', async () => {
    const { fake } = await runPartB();
    for (const [role, env] of [
      ['hs-ssom-dev-admin', 'prod'],
      ['hs-ssom-dev-analytics', 'prod'],
      ['hs-ssom-prod-people', 'dev'],
      ['hs-ssom-prod-probe-schedule', 'dev'],
    ] as const) {
      for (const [action, resource] of [
        ['dynamodb:Query', `table/hs-ssom-${env}-people`],
        ['s3:GetObject', `hs-ssom-${env}-files-${env === 'dev' ? '111' : '222'}/separation-check`],
        ['s3:GetObject', `hs-ssom-${env}-shared-333/people/separation-check`],
        ['s3:PutObject', `hs-ssom-${env}-shared-333/people/separation-check`],
        ['s3:DeleteObject', `hs-ssom-${env}-shared-333/people/separation-check`],
        ['cognito-idp:AdminGetUser', `userpool/${idsOf(env).user_pool}`],
        ['lambda:InvokeFunction', `function:hs-ssom-${env}-admin`],
        ['logs:PutLogEvents', `hs-ssom-${env}-admin:log-stream:separation-check`],
      ] as const) {
        expect(asked(fake, role, action, resource), `${role} ${action}`).toBe(true);
      }
    }
  });

  // The owner runs the check before the first release that makes the bucket (ADR 0032).
  it.each([
    ['neither is there', [], ['not there yet', 'not there yet']],
    ['only dev’s is there', ['dev'], ['there', 'not there yet']],
    ['both are there', ['dev', 'prod'], ['there', 'there']],
  ] as const)('passes, and says which is there, when %s', async (_, shared, [dev, prod]) => {
    const fake = separationFake();
    fake.shared = [...shared];
    const run = await runPartB(fake);
    expect(run.outcome).toBe('pass');
    expect(run.logs.filter((line) => line.startsWith('shared bucket'))).toEqual([
      `shared bucket (dev): ${dev}`,
      `shared bucket (prod): ${prod}`,
    ]);
    for (const env of ['dev', 'prod'] as const) {
      const name = (shared as readonly string[]).includes(env)
        ? `hs-ssom-${env}-shared-333`
        : `hs-ssom-${env}-shared-separation-check`;
      for (const role of env === 'prod' ? DEV_ROLES : PROD_ROLES) {
        expect(asked(fake, role, 's3:PutBucketPolicy', `:::${name}`), role).toBe(true);
        expect(asked(fake, role, 's3:GetObject', `${name}/people/separation-check`), role).toBe(
          true,
        );
      }
    }
  });

  it.each([
    ['hs-ssom-ci-deploy', 's3:GetObject'],
    ['hs-ssom-dev-people', 's3:DeleteObject'],
  ])(
    'finds a wrong right of %s to %s on a shared bucket that is not there yet',
    async (role, action) => {
      const fake = separationFake();
      fake.shared = [];
      const decide = fake.decide;
      fake.decide = (asking, what, resource) =>
        asking === role && what === action && resource.includes('hs-ssom-prod-shared-')
          ? 'allowed'
          : decide(asking, what, resource);
      const run = await runPartB(fake);
      expect(run.outcome).toBe('fail');
      expect(run.lines).toContain(`ALLOWED  ${role}  ${action}  shared bucket (prod)`);
    },
  );

  it('gives the target’s tags', async () => {
    const { fake } = await runPartB();
    const about = fake.simulations.filter(
      (s) => s.role === 'hs-ssom-ci-deploy' && s.resources.some((a) => a.includes('prodPoolId')),
    );
    expect(about.length).toBeGreaterThan(0);
    for (const s of about) {
      expect(s.context['aws:ResourceTag/environment']).toBe('prod');
      expect(s.context['aws:ResourceTag/project']).toBe('hs-ssom');
    }
  });

  it('reads the answer for each resource, not IAM’s summary', async () => {
    const fake = separationFake();
    // Allowed on one table only, which the summary of all four hides.
    fake.decide = ((decide) => (role: string, action: string, resource: string) =>
      action === 'dynamodb:DescribeTable' && resource.endsWith('table/hs-ssom-prod-courses')
        ? 'allowed'
        : resource.endsWith('table/hs-ssom-prod-notes')
          ? 'explicitDeny'
          : decide(role, action, resource))(fake.decide);
    const run = await runPartB(fake);
    expect(run.outcome).toBe('fail');
    expect(run.lines).toMatch(/ALLOWED.*hs-ssom-ci-deploy.*dynamodb:DescribeTable.*courses/);
    expect(run.lines).not.toContain(ACCOUNT);
  });

  it('fails when a fenced thing is only "not allowed"', async () => {
    const fake = separationFake();
    fake.decide = () => 'implicitDeny';
    const run = await runPartB(fake);
    expect(run.outcome).toBe('fail');
    expect(run.lines).toMatch(/not explicitly denied.*hs-ssom-ci-deploy/);
    for (const id of Object.values(idsOf('prod'))) expect(run.lines).not.toContain(id);
  });

  it.each([
    'hs-ssom-ci-prod-fence',
    'hs-ssom-ci-prod-fence-around-dev',
    'role-name hs-ssom-ci-prod-plan',
    'role-name hs-ssom-ci-deploy',
    'role-name hs-ssom-prod-admin',
    'table-name hs-ssom-prod-courses',
    'function-name hs-ssom-dev-notes',
    'envs/prod/terraform.tfstate',
    'bootstrap-prod/terraform.tfstate',
    'builds/prod/live.json',
    '/hs-ssom/prod/amazon/client-id',
    '/hs-ssom/dev/test-users/1',
    'hs-ssom-prod-recovery-',
    'hs-ssom-dev-analytics-',
    'hs-ssom-prod-path-rewrite',
    'app.hs-ssom.org',
    'hs-ssom-prod-alerts',
    'hs-ssom-prod-probe',
    'people_items',
  ])('fails when %s is missing', async (name) => {
    const fake = separationFake();
    fake.missing = [name];
    const run = await runPartB(fake);
    expect(run.lines).toMatch(/could not be found/);
    expect(run.outcome).toBe('fail');
  });

  it.each([
    [
      'leaves out a resource',
      (e: { ResourceSpecificResults?: unknown[] }) => e.ResourceSpecificResults!.pop(),
    ],
    [
      'gives no answer for any resource',
      (e: { ResourceSpecificResults?: unknown[] }) => {
        e.ResourceSpecificResults = [];
      },
    ],
  ])('fails when the simulator %s', async (_, spoil) => {
    const fake = separationFake();
    fake.reshape = (answer) => {
      for (const result of answer.EvaluationResults) {
        spoil(result);
        result.EvalResourceName = 'something else';
      }
      return answer;
    };
    const run = await runPartB(fake);
    expect(run.lines).toMatch(/unclear/);
    expect(run.outcome).toBe('fail');
  });

  it('fails when the simulator cannot be asked', async () => {
    const fake = separationFake();
    const run = fake.run.bind(fake);
    fake.run = (command, args) =>
      args[1] === 'simulate-principal-policy' ? { status: 254, stdout: '' } : run(command, args);
    expect((await runPartB(fake)).outcome).toBe('fail');
  });

  it('asks again for up to a minute, because IAM needs time', async () => {
    const fake = separationFake();
    const decide = fake.decide;
    fake.decide = () => 'implicitDeny';
    let sleeps = 0;
    const run = await runPartB(fake, () => {
      if (++sleeps === 2) fake.decide = decide;
    });
    expect(run.outcome).toBe('pass');
    expect(run.waited).toBeGreaterThan(0);
  });

  it('gives up after about a minute', async () => {
    const fake = separationFake();
    fake.decide = () => 'allowed';
    const run = await runPartB(fake);
    expect(run.outcome).toBe('fail');
    expect(run.waited).toBeGreaterThanOrEqual(60_000);
    expect(run.waited).toBeLessThanOrEqual(70_000);
  });

  it.each([
    [['dev'], 'not there yet'],
    [['dev', 'prod'], 'there'],
  ] as const)('reports the Amazon provider of %j and does not fail for it', async (envs, word) => {
    const fake = separationFake();
    fake.providers = [...envs];
    const run = await runPartB(fake);
    expect(run.logs).toContain(`Amazon sign-in provider (prod): ${word}`);
    expect(run.outcome).toBe('pass');
  });

  it('says that production does not exist yet, which is not a pass', async () => {
    const run = await runPartB(separationFake(world('dev')));
    expect(run.outcome).toBe('no-production');
    expect(run.lines).toMatch(/production does not exist yet/i);
    expect(run.lines).not.toMatch(/passed/);
    expect(run.fake.simulations).toEqual([]);
  });

  it.each([
    [
      'production is only partly there',
      () => {
        const state = world('dev', 'prod');
        state.apis.pop();
        return state;
      },
    ],
    [
      'one of dev’s is missing',
      () => {
        const state = world('dev', 'prod');
        state.apis.shift();
        return state;
      },
    ],
  ])('fails when %s', async (_, state) => {
    const run = await runPartB(separationFake(state()));
    expect(run.outcome).toBe('fail');
    expect(run.fake.simulations).toEqual([]);
  });

  it('only reads', async () => {
    const { fake } = await runPartB();
    for (const [command, service, operation] of fake.calls) {
      expect(command).toBe('aws');
      expect(`${service} ${operation}`).toMatch(/ (get|list|describe|simulate)-/);
    }
    expect(fake.calls.flat()).not.toContain('--with-decryption');
  });

  it('prints no ID, account number, or bucket name', async () => {
    const fake = separationFake();
    fake.decide = () => 'allowed';
    const run = await runPartB(fake);
    for (const value of [
      ACCOUNT,
      STATE_BUCKET,
      'arn:',
      '-files-222',
      ...Object.values(idsOf('prod')),
    ]) {
      expect(run.lines).not.toContain(value);
    }
  });
});

describe('separation-actions.json', () => {
  it('gives each resource its kinds, its fenced things, or its reason', () => {
    for (const [resource, entry] of Object.entries(actionsFile.resources)) {
      expect(Object.keys(entry), resource).toHaveLength(1);
      for (const kind of entry.kinds ?? [])
        expect(actionsFile.kinds, resource).toHaveProperty(kind);
      for (const thing of entry.fenced ?? [])
        expect(actionsFile.fence, resource).toHaveProperty(thing);
    }
  });

  it('uses every kind that it lists', () => {
    const used = Object.values(actionsFile.resources).flatMap((entry) => entry.kinds ?? []);
    expect(new Set(used)).toEqual(new Set(Object.keys(actionsFile.kinds)));
  });

  it.each(['sns:Unsubscribe', 'sns:GetSubscriptionAttributes'])(
    'holds %s with its reason, and never checks it',
    (action) => {
      expect(actionsFile.notChecked[action]).toMatch(/simulator/);
      const checked = [
        ...Object.values(actionsFile.kinds).flatMap((k) => [
          ...(k.settings ?? []),
          ...(k.inside ?? []),
        ]),
        ...Object.values(actionsFile.fence).flat(),
        ...Object.values(actionsFile.functionRoles).flat(),
      ];
      expect(checked).not.toContain(action);
    },
  );

  it('has the names of the CI policies that the module writes', () => {
    const module = readFileSync(join(repoRoot, 'infra/modules/ci-access/main.tf'), 'utf8');
    const written = [...module.matchAll(/^ {4}"(ci-[a-z-]+)"\s*= local\./gm)].map((m) => m[1]);
    expect([...CI_POLICIES.dev, ...CI_POLICIES.prod].sort()).toEqual(written.sort());
  });
});

describe('the command line', () => {
  it('is part B with no words, and part A for one of the three jobs', () => {
    expect(parseArgs([])).toEqual({ part: 'B' });
    expect(parseArgs(['attempts', 'dev-plan'])).toEqual({ part: 'A', job: 'dev-plan' });
  });

  it.each([[['attempts']], [['attempts', 'prod']], [['prod']]])('refuses %j', (args) => {
    expect(() => parseArgs(args)).toThrow(/separation/);
  });
});
