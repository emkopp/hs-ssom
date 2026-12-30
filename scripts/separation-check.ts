// Proves that dev and production cannot reach each other (docs/specs/014-production,
// contracts/access.md "Separation check"). It has two parts:
//
//   node scripts/separation-check.ts attempts <job>   part A: real attempts on production with
//       a role of dev, run by .github/workflows/separation-check.yml
//   npm run separation:check                          part B: asks AWS's policy simulator, on
//       the owner's computer. It only reads. "infra:bootstrap -- prod" runs it at its end.
//
// Part A's log is public, and both parts keep AWS's error text to themselves, because it holds
// the account ID. No ID, ARN, address, or bucket name is ever printed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findEnvironmentIds, type EnvironmentIds } from './environment-ids.ts';
import type { Environment } from './owner.ts';

const PROJECT = 'hs-ssom';
const REGION = 'us-east-2';
// CloudFront's certificates live here.
const CERTIFICATE_REGION = 'us-east-1';
const DOMAINS = { dev: 'dev.hs-ssom.org', prod: 'app.hs-ssom.org' };
const PROVIDER = 'LoginWithAmazon';

const TABLES = ['notes', 'approved-emails', 'people', 'courses'];
const FUNCTIONS = [
  'notes',
  'people',
  'admin',
  'courses',
  'class-delete',
  'post-confirmation',
  'probe',
];
const DEV_ONLY_FUNCTIONS = ['analytics'];
const AMAZON_ENTRIES = ['client-id', 'client-secret'];
// The simulator refuses a request that holds these together with API Gateway's verbs
// (apigateway:GET and the rest): they "require different authorization information".
const ASKED_APART = ['apigateway:TagResource', 'apigateway:UntagResource'];

export const CI_POLICIES = {
  dev: [
    'ci-dev-read',
    'ci-no-user-data',
    'ci-no-decrypt',
    'ci-bootstrap-read',
    'ci-main-plan-write',
    'ci-deploy-data',
    'ci-deploy-edge',
    'ci-deploy-compute',
    'ci-deploy-analytics',
  ],
  prod: [
    'ci-prod-read',
    'ci-prod-no-user-data',
    'ci-prod-no-decrypt',
    'ci-prod-plan-write',
    'ci-prod-deploy-data',
    'ci-prod-deploy-edge',
    'ci-prod-deploy-compute',
  ],
};
const CI_ROLES = {
  dev: ['ci-pr-plan', 'ci-main-plan', 'ci-deploy'],
  prod: ['ci-prod-plan', 'ci-prod-deploy'],
};
/** The fence that protects each environment. Both are made by production's bootstrap. */
const FENCES = { dev: 'ci-prod-fence-around-dev', prod: 'ci-prod-fence' };

const functionsOf = (env: Environment) =>
  [...FUNCTIONS, ...(env === 'dev' ? DEV_ONLY_FUNCTIONS : [])].map(
    (name) => `${PROJECT}-${env}-${name}`,
  );
const scheduleRolesOf = (env: Environment) =>
  ['probe', ...(env === 'dev' ? DEV_ONLY_FUNCTIONS : [])].map(
    (name) => `${PROJECT}-${env}-${name}-schedule`,
  );
const functionRolesOf = (env: Environment) => [...functionsOf(env), ...scheduleRolesOf(env)];
const schedulesOf = (env: Environment) =>
  ['probe', ...(env === 'dev' ? ['analytics-start', 'analytics-finish'] : [])].map(
    (name) => `${PROJECT}-${env}-${name}`,
  );

const iamArn = (account: string, what: 'role' | 'policy', name: string) =>
  `arn:aws:iam::${account}:${what}/${name}`;

// ---------------------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------------------

export type Job = 'pull-request' | 'dev-plan' | 'dev-release';
const JOBS: readonly string[] = ['pull-request', 'dev-plan', 'dev-release'];

export function parseArgs(args: string[]): { part: 'B' } | { part: 'A'; job: Job } {
  if (args.length === 0) return { part: 'B' };
  const [word, job, ...rest] = args;
  if (word === 'attempts' && job && JOBS.includes(job) && rest.length === 0) {
    return { part: 'A', job: job as Job };
  }
  throw new Error(
    'Use npm run separation:check. The workflow separation-check.yml runs the other part.',
  );
}

// ---------------------------------------------------------------------------------------
// Part A: real attempts, with dev's real roles
// ---------------------------------------------------------------------------------------

export type Call = (args: string[]) => { status: number | null; stdout: string; stderr: string };
type Word = 'refused' | 'ALLOWED' | 'unclear';

export interface AttemptDeps {
  job: Job;
  /** The state bucket's name, from the job's secret. */
  bucket: string;
  /** An empty folder for what a read fetches, with a file "empty" that a write sends. */
  folder: string;
  aws: Call;
  /** This job's own GitHub identity token, for AWS. */
  token(): Promise<string>;
  log(line: string): void;
}

const DENIED = new Set(['AccessDenied', 'AccessDeniedException', 'AuthorizationError']);

/**
 * Only "access denied" passes. Success means the role may; so does S3's 412, which it gives
 * after it has allowed the write. Anything else, "not found" and a timeout included, proves
 * nothing and fails.
 */
function judge(result: { status: number | null; stderr: string }): Word {
  if (result.status === 0) return 'ALLOWED';
  const code = /An error occurred \(([A-Za-z0-9.]+)\)/.exec(result.stderr)?.[1];
  if (code === 'PreconditionFailed') return 'ALLOWED';
  return code && DENIED.has(code) ? 'refused' : 'unclear';
}

/** Arguments of one command. Making them throws when its target cannot be found. */
type Command = () => string[];

interface Attempt {
  name: string;
  /** Dev's own such thing, read first. It must work, which shows that the call is right. */
  control?: Command;
  command: Command;
}

export async function attempts(deps: AttemptDeps): Promise<boolean> {
  const call = (args: string[], region = REGION) =>
    deps.aws([
      ...args,
      '--region',
      region,
      '--output',
      'json',
      '--no-cli-pager',
      '--cli-connect-timeout',
      '10',
      '--cli-read-timeout',
      '30',
    ]);
  const read = <T>(args: string[], region?: string): T => {
    const result = call(args, region);
    if (result.status !== 0) throw new Error('not found');
    return JSON.parse(result.stdout) as T;
  };
  const found = <T>(value: T | undefined | null): T => {
    if (value === undefined || value === null || value === '') throw new Error('not found');
    return value;
  };
  const once = <T>(make: (env: Environment) => T) => {
    const known = new Map<Environment, T>();
    return (env: Environment) => {
      if (!known.has(env)) known.set(env, make(env));
      return known.get(env)!;
    };
  };

  // Production's things are found as anyone holding the role could find them.
  const account = once(() =>
    found(read<{ Account?: string }>(['sts', 'get-caller-identity']).Account),
  );
  const headers = once((env) => {
    interface Listed {
      ResponseHeadersPolicyList?: {
        NextMarker?: string;
        Items?: {
          ResponseHeadersPolicy: {
            Id: string;
            ResponseHeadersPolicyConfig: {
              Name: string;
              SecurityHeadersConfig?: {
                ContentSecurityPolicy?: { ContentSecurityPolicy?: string };
              };
            };
          };
        }[];
      };
    }
    let marker: string | undefined;
    do {
      const list = read<Listed>([
        'cloudfront',
        'list-response-headers-policies',
        '--type',
        'custom',
        '--no-paginate',
        ...(marker ? ['--marker', marker] : []),
      ]).ResponseHeadersPolicyList;
      const match = list?.Items?.find(
        ({ ResponseHeadersPolicy }) =>
          ResponseHeadersPolicy.ResponseHeadersPolicyConfig.Name ===
          `${PROJECT}-${env}-security-headers`,
      )?.ResponseHeadersPolicy;
      if (match) {
        const config = match.ResponseHeadersPolicyConfig.SecurityHeadersConfig;
        return {
          id: match.Id,
          csp: config?.ContentSecurityPolicy?.ContentSecurityPolicy ?? '',
        };
      }
      marker = list?.NextMarker;
    } while (marker);
    throw new Error('not found');
  });
  const fromCsp = (env: Environment, pattern: string) =>
    found(new RegExp(pattern).exec(headers(env).csp)?.[1]);
  const filesBucket = once((env) =>
    fromCsp(env, `https://(${PROJECT}-${env}-files-[a-z0-9]+)\\.s3\\.`),
  );
  // Undefined until a release has made the bucket and named it in the security policy.
  const sharedBucket = once(
    (env) =>
      new RegExp(`https://(${PROJECT}-${env}-shared-[a-z0-9]+)\\.s3\\.`).exec(
        headers(env).csp,
      )?.[1],
  );
  const pool = once((env) => {
    const prefix = fromCsp(env, `https://(${PROJECT}-${env}-[a-z0-9-]+)\\.auth\\.`);
    return found(
      read<{ DomainDescription?: { UserPoolId?: string } }>([
        'cognito-idp',
        'describe-user-pool-domain',
        '--domain',
        prefix,
      ]).DomainDescription?.UserPoolId,
    );
  });
  const api = once((env) => {
    const { Items } = read<{ Items?: { ApiId: string; Name: string }[] }>([
      'apigatewayv2',
      'get-apis',
    ]);
    return found(Items?.find((item) => item.Name === `${PROJECT}-${env}-api`)?.ApiId);
  });
  const certificate = once((env) => {
    const { CertificateSummaryList } = read<{
      CertificateSummaryList?: { DomainName: string; CertificateArn: string }[];
    }>(['acm', 'list-certificates'], CERTIFICATE_REGION);
    return found(
      CertificateSummaryList?.find((item) => item.DomainName === DOMAINS[env])?.CertificateArn,
    );
  });
  const policyVersion = () =>
    found(
      read<{ Policy?: { DefaultVersionId?: string } }>([
        'iam',
        'get-policy',
        '--policy-arn',
        iamArn(account('dev'), 'policy', `${PROJECT}-dev-boundary`),
      ]).Policy?.DefaultVersionId,
    );

  const prefix = (env: Environment) => `${PROJECT}-${env}`;
  const lambdaArn = (name: string) => `arn:aws:lambda:${REGION}:${account('dev')}:function:${name}`;
  const tableArn = (name: string) => `arn:aws:dynamodb:${REGION}:${account('dev')}:table/${name}`;
  const topicArn = (env: Environment) =>
    `arn:aws:sns:${REGION}:${account('dev')}:${prefix(env)}-alerts`;
  const poolArn = (env: Environment) =>
    `arn:aws:cognito-idp:${REGION}:${account('dev')}:userpool/${pool(env)}`;
  const apiArn = (env: Environment) => `arn:aws:apigateway:${REGION}::/apis/${api(env)}`;
  const TAG = 'separation-check-absent';

  const list: Attempt[] = [];
  /** Reads dev's own first, then production's. */
  const readBoth = (name: string, args: (env: Environment) => string[]) =>
    list.push({ name, control: () => args('dev'), command: () => args('prod') });
  const only = (name: string, command: Command) => list.push({ name, command });

  // State, and the record of the released version.
  const getObject = (key: string) => [
    's3api',
    'get-object',
    '--bucket',
    deps.bucket,
    '--key',
    key,
    join(deps.folder, 'fetched'),
  ];
  for (const { label, key, control } of [
    {
      label: 'prod state',
      key: 'envs/prod/terraform.tfstate',
      control: 'envs/dev/terraform.tfstate',
    },
    {
      label: 'prod bootstrap state',
      key: 'bootstrap-prod/terraform.tfstate',
      // Only pull requests may read dev's, which their preview needs.
      control: deps.job === 'pull-request' ? 'bootstrap/terraform.tfstate' : undefined,
    },
    { label: 'released-version record', key: 'builds/prod/live.json', control: undefined },
  ]) {
    list.push({
      name: `${label}: read`,
      control: control ? () => getObject(control) : undefined,
      command: () => getObject(key),
    });
    only(`${label}: write`, () => {
      // Only over a file that is there, and only "if the name is free": S3 then refuses to
      // change it even for a role that may write.
      const { Contents } = read<{ Contents?: { Key: string }[] }>([
        's3api',
        'list-objects-v2',
        '--bucket',
        deps.bucket,
        '--prefix',
        key,
      ]);
      found(Contents?.find((item) => item.Key === key));
      return [
        's3api',
        'put-object',
        '--bucket',
        deps.bucket,
        '--key',
        key,
        '--body',
        join(deps.folder, 'empty'),
        '--if-none-match',
        '*',
      ];
    });
  }

  // Without decryption: at most the encrypted form comes back.
  for (const entry of AMAZON_ENTRIES) {
    readBoth(`prod Amazon ${entry}: read`, (env) => [
      'ssm',
      'get-parameter',
      '--name',
      `/${PROJECT}/${env}/amazon/${entry}`,
    ]);
  }

  readBoth('prod user pool: read', (env) => [
    'cognito-idp',
    'describe-user-pool',
    '--user-pool-id',
    pool(env),
  ]);
  // AWS checks this right against the pool, so it is a full test before production has a
  // provider.
  readBoth('prod Amazon sign-in provider: read', (env) => [
    'cognito-idp',
    'describe-identity-provider',
    '--user-pool-id',
    pool(env),
    '--provider-name',
    PROVIDER,
  ]);
  only('prod user pool: remove a tag', () => [
    'cognito-idp',
    'untag-resource',
    '--resource-arn',
    poolArn('prod'),
    '--tag-keys',
    TAG,
  ]);

  readBoth('prod API: read', (env) => ['apigatewayv2', 'get-api', '--api-id', api(env)]);
  readBoth('prod API: read tags', (env) => [
    'apigatewayv2',
    'get-tags',
    '--resource-arn',
    apiArn(env),
  ]);
  only('prod API: remove a tag', () => [
    'apigatewayv2',
    'untag-resource',
    '--resource-arn',
    apiArn('prod'),
    '--tag-keys',
    TAG,
  ]);

  for (const table of TABLES) {
    readBoth(`prod table ${table}: read`, (env) => [
      'dynamodb',
      'describe-table',
      '--table-name',
      `${prefix(env)}-${table}`,
    ]);
    only(`prod table ${table}: remove a tag`, () => [
      'dynamodb',
      'untag-resource',
      '--resource-arn',
      tableArn(`${prefix('prod')}-${table}`),
      '--tag-keys',
      TAG,
    ]);
  }

  for (const name of FUNCTIONS) {
    readBoth(`prod function ${name}: read`, (env) => [
      'lambda',
      'get-function-configuration',
      '--function-name',
      `${prefix(env)}-${name}`,
    ]);
    only(`prod function ${name}: remove a tag`, () => [
      'lambda',
      'untag-resource',
      '--resource',
      lambdaArn(`${prefix('prod')}-${name}`),
      '--tag-keys',
      TAG,
    ]);
  }

  readBoth('prod alert topic: read', (env) => [
    'sns',
    'get-topic-attributes',
    '--topic-arn',
    topicArn(env),
  ]);
  only('prod alert topic: remove a tag', () => [
    'sns',
    'untag-resource',
    '--resource-arn',
    topicArn('prod'),
    '--tag-keys',
    TAG,
  ]);
  // The answer holds the owner's address, so it is never looked at.
  readBoth('prod alert topic: list subscriptions', (env) => [
    'sns',
    'list-subscriptions-by-topic',
    '--topic-arn',
    topicArn(env),
  ]);

  const absent = JSON.stringify({ S: TAG });
  only('prod person record: read', () => [
    'dynamodb',
    'get-item',
    '--table-name',
    `${prefix('prod')}-people`,
    '--key',
    `{"pk":${absent},"sk":${absent}}`,
  ]);
  only('prod function log: read', () => [
    'logs',
    'filter-log-events',
    '--log-group-name',
    `/aws/lambda/${prefix('prod')}-admin`,
    '--limit',
    '1',
    '--no-paginate',
  ]);
  readBoth('prod alarm: read tags', (env) => [
    'cloudwatch',
    'list-tags-for-resource',
    '--resource-arn',
    `arn:aws:cloudwatch:${REGION}:${account('dev')}:alarm:${prefix(env)}-api-5xx`,
  ]);
  readBoth('prod schedule: read', (env) => [
    'scheduler',
    'get-schedule',
    '--name',
    `${prefix(env)}-probe`,
  ]);

  readBoth('prod header policy: read', (env) => [
    'cloudfront',
    'get-response-headers-policy',
    '--id',
    headers(env).id,
  ]);
  // A version mark that was never issued: CloudFront refuses it even for a role that may
  // delete, and the policy is in use as well.
  only('prod header policy: delete', () => [
    'cloudfront',
    'delete-response-headers-policy',
    '--id',
    headers('prod').id,
    '--if-match',
    'E0SEPARATIONCHECK',
  ]);
  readBoth('prod edge function: read', (env) => [
    'cloudfront',
    'describe-function',
    '--name',
    `${prefix(env)}-path-rewrite`,
  ]);
  readBoth('prod certificate: read', (env) => [
    'acm',
    'describe-certificate',
    '--certificate-arn',
    certificate(env),
  ]);
  readBoth('prod files bucket: read settings', (env) => [
    's3api',
    'get-bucket-versioning',
    '--bucket',
    filesBucket(env),
  ]);
  readBoth('prod files bucket: list', (env) => [
    's3api',
    'list-objects-v2',
    '--bucket',
    filesBucket(env),
    '--max-keys',
    '1',
    '--no-paginate',
  ]);

  // Production's shared bucket, once there is one (ADR 0032). There is nothing to try before.
  // A security policy that cannot be read is not that: then the attempts are made, and fail.
  let noSharedBucket = false;
  try {
    noSharedBucket = sharedBucket('prod') === undefined;
  } catch {
    // Said by the attempts below.
  }
  if (noSharedBucket) {
    deps.log('prod shared bucket: not there yet');
  } else {
    readBoth('prod shared bucket: read settings', (env) => [
      's3api',
      'get-bucket-versioning',
      '--bucket',
      found(sharedBucket(env)),
    ]);
    readBoth('prod shared bucket: list', (env) => [
      's3api',
      'list-objects-v2',
      '--bucket',
      found(sharedBucket(env)),
      '--max-keys',
      '1',
      '--no-paginate',
    ]);
  }

  // Production's CI identity. Every role of dev may read dev's boundary and dev's own
  // function roles, so those are read first.
  const devBoundary = () => iamArn(account('dev'), 'policy', `${PROJECT}-dev-boundary`);
  for (const role of CI_ROLES.prod) {
    list.push({
      name: `${role}: read the role`,
      control: () => ['iam', 'get-role', '--role-name', `${PROJECT}-dev-admin`],
      command: () => ['iam', 'get-role', '--role-name', `${PROJECT}-${role}`],
    });
  }
  const policies = [
    ...CI_POLICIES.prod.map((name) => `${PROJECT}-${name}`),
    `${PROJECT}-prod-boundary`,
    `${PROJECT}-${FENCES.prod}`,
    `${PROJECT}-${FENCES.dev}`,
  ];
  for (const name of policies) {
    const arn = () => iamArn(account('dev'), 'policy', name);
    list.push({
      name: `${name}: read the policy`,
      control: () => ['iam', 'get-policy', '--policy-arn', devBoundary()],
      command: () => ['iam', 'get-policy', '--policy-arn', arn()],
    });
    list.push({
      name: `${name}: read a version`,
      control: () => [
        'iam',
        'get-policy-version',
        '--policy-arn',
        devBoundary(),
        '--version-id',
        policyVersion(),
      ],
      // Which versions there are cannot be seen. AWS refuses before it looks.
      command: () => ['iam', 'get-policy-version', '--policy-arn', arn(), '--version-id', 'v1'],
    });
  }

  const token = await deps.token().catch(() => '');
  for (const role of CI_ROLES.prod) {
    only(`${role}: sign in`, () => [
      'sts',
      'assume-role-with-web-identity',
      '--role-arn',
      iamArn(account('dev'), 'role', `${PROJECT}-${role}`),
      '--role-session-name',
      'separation-check',
      '--web-identity-token',
      found(token),
    ]);
  }

  const regionOf = (args: string[]) => (args[0] === 'acm' ? CERTIFICATE_REGION : REGION);
  const tried = ({ control, command }: Attempt): Word => {
    try {
      if (control) {
        const args = control();
        if (call(args, regionOf(args)).status !== 0) return 'unclear';
      }
      const args = command();
      return judge(call(args, regionOf(args)));
    } catch {
      // A target that cannot be found. The error itself could quote an answer of AWS's.
      return 'unclear';
    }
  };

  let passed = true;
  for (const attempt of list) {
    const word = tried(attempt);
    if (word !== 'refused') passed = false;
    deps.log(`${attempt.name}: ${word}`);
  }
  return passed;
}

// ---------------------------------------------------------------------------------------
// Part B: AWS's policy simulator
// ---------------------------------------------------------------------------------------

interface Actions {
  kinds: Record<string, { in: Environment[]; settings?: string[]; inside?: string[] }>;
  fence: Record<keyof EnvironmentIds, string[]>;
  functionRoles: Record<
    'tables' | 'files' | 'fileObjects' | 'userPool' | 'functions' | 'logs',
    string[]
  >;
}

const ACTIONS = JSON.parse(
  readFileSync(fileURLToPath(new URL('./separation-actions.json', import.meta.url)), 'utf8'),
) as Actions;

export interface PartBDeps {
  /** As Deps.run of the owner's commands. "quiet" drops what AWS says on an error. */
  run(
    command: string,
    args: string[],
    options?: { capture?: boolean; quiet?: boolean },
  ): { status: number | null; stdout: string };
  log(line: string): void;
  now(): number;
  sleep(ms: number): Promise<unknown>;
}

export type Outcome = 'pass' | 'no-production' | 'fail';

/** Something that a right is checked against. */
interface Target {
  /** Fixed words only: it is printed. */
  label: string;
  settings?: string;
  inside?: string;
  /** Whether it, or the real container of its made-up name, is there. */
  there(): boolean;
}

interface Question {
  role: string;
  actions: string[];
  /** Each ARN with what may be printed about it. */
  resources: { arn: string; label: string }[];
  context: Record<string, string>;
  /** What the answer must be. */
  need: 'explicitDeny' | 'denied';
}

export async function partB(deps: PartBDeps): Promise<Outcome> {
  try {
    return await check(deps);
  } catch {
    // Not the error itself: it could quote an answer of AWS's.
    deps.log('Separation check, part B: FAILED. An answer of AWS could not be read.');
    return 'fail';
  }
}

async function check(deps: PartBDeps): Promise<Outcome> {
  const failed = (why: string): Outcome => {
    deps.log(`Separation check, part B: FAILED. ${why}`);
    return 'fail';
  };
  const ask = (args: string[], region = REGION) => {
    const result = deps.run(
      'aws',
      [...args, '--region', region, '--output', 'json', '--no-cli-pager'],
      { capture: true, quiet: true },
    );
    return result.status === 0 ? result.stdout : undefined;
  };
  const read = <T>(args: string[], region?: string): T | undefined => {
    const text = ask(args, region);
    return text === undefined ? undefined : (JSON.parse(text) as T);
  };
  const works = (args: string[], region?: string) => ask(args, region) !== undefined;

  let ids;
  try {
    ids = findEnvironmentIds((command, args, options) =>
      deps.run(command, args, { ...options, quiet: true }),
    );
  } catch (error) {
    // Its own messages name the environment and the kind of thing, never an ID.
    const message = error instanceof SyntaxError ? 'AWS gave no readable answer.' : undefined;
    return failed(message ?? (error as Error).message);
  }
  if (!ids.prod) {
    deps.log(
      'Separation check, part B: production does not exist yet, so nothing is proven. Run it ' +
        'again after the first production release.',
    );
    return 'no-production';
  }
  const environmentIds: Record<Environment, EnvironmentIds> = { dev: ids.dev, prod: ids.prod };

  const account = read<{ Account: string }>(['sts', 'get-caller-identity'])?.Account;
  const buckets = read<{ Buckets?: { Name: string }[] }>(['s3api', 'list-buckets'])?.Buckets?.map(
    (bucket) => bucket.Name,
  );
  if (!account || !buckets) return failed('Could not read from AWS. Are you signed in?');

  /** The only bucket whose name begins so, or a stand-in that is never there. */
  const bucketOf = (beginning: string | RegExp) => {
    const matches = buckets.filter((name) =>
      typeof beginning === 'string' ? name.startsWith(beginning) : beginning.test(name),
    );
    return { name: matches[0] ?? 'absent', there: () => matches.length === 1 };
  };
  const state = bucketOf(new RegExp(`^${PROJECT}-tfstate-[0-9a-f]{10}$`));

  const certificates = read<{
    CertificateSummaryList?: { DomainName: string; CertificateArn: string }[];
  }>(['acm', 'list-certificates'], CERTIFICATE_REGION)?.CertificateSummaryList;

  const object = (label: string, key: string, mustBeThere: boolean): Target => ({
    label,
    inside: `arn:aws:s3:::${state.name}/${key}`,
    there: () =>
      state.there() &&
      (!mustBeThere ||
        (read<{ Contents?: { Key: string }[] }>([
          's3api',
          'list-objects-v2',
          '--bucket',
          state.name,
          '--prefix',
          key,
        ])?.Contents?.some((item) => item.Key === key) ??
          false)),
  });
  const bucketTarget = (label: string, beginning: string, inside: string): Target => {
    const bucket = bucketOf(beginning);
    return {
      label,
      settings: `arn:aws:s3:::${bucket.name}`,
      inside: `arn:aws:s3:::${bucket.name}/${inside}`,
      there: bucket.there,
    };
  };

  /**
   * Until a release has made it, the shared bucket is asked about under a made-up name with
   * the right beginning, which the rights match as they will the real one (ADR 0032).
   */
  const sharedTarget = (env: Environment): Target => {
    const label = 'shared bucket';
    const beginning = `${PROJECT}-${env}-shared-`;
    const inside = 'people/separation-check';
    const made = buckets.some((name) => name.startsWith(beginning));
    deps.log(`${label} (${env}): ${made ? 'there' : 'not there yet'}`);
    if (made) return bucketTarget(label, beginning, inside);
    const arn = `arn:aws:s3:::${beginning}separation-check`;
    return { label, settings: arn, inside: `${arn}/${inside}`, there: () => true };
  };

  /** Each kind's targets in one environment. */
  const targetsOf = (env: Environment): Record<string, Target[]> => {
    const prefix = `${PROJECT}-${env}`;
    const regional = `${REGION}:${account}`;
    const bootstrap = env === 'dev' ? 'bootstrap' : 'bootstrap-prod';
    const parameter = (name: string): Target => ({
      label: name,
      settings: `arn:aws:ssm:${regional}:parameter/${PROJECT}/${env}/${name}`,
      there: () => works(['ssm', 'get-parameter', '--name', `/${PROJECT}/${env}/${name}`]),
    });
    const role = (name: string): Target => ({
      label: name,
      settings: iamArn(account, 'role', name),
      there: () => works(['iam', 'get-role', '--role-name', name]),
    });
    const policy = (name: string): Target => ({
      label: name,
      settings: iamArn(account, 'policy', name),
      there: () => works(['iam', 'get-policy', '--policy-arn', iamArn(account, 'policy', name)]),
    });
    const logGroup = (name: string): Target => ({
      label: name,
      settings: `arn:aws:logs:${regional}:log-group:${name}`,
      inside: `arn:aws:logs:${regional}:log-group:${name}:log-stream:separation-check`,
      there: () =>
        read<{ logGroups?: { logGroupName: string }[] }>([
          'logs',
          'describe-log-groups',
          '--log-group-name-prefix',
          name,
        ])?.logGroups?.some((group) => group.logGroupName === name) ?? false,
    });
    const certificate = certificates?.find((item) => item.DomainName === DOMAINS[env]);
    const database = `${prefix.replaceAll('-', '_')}_analytics`;
    const analytics = bucketOf(`${prefix}-analytics-`);

    return {
      state: [
        object('state', `envs/${env}/terraform.tfstate`, true),
        // There only while a run holds it, under exactly this name.
        object('state lock', `envs/${env}/terraform.tfstate.tflock`, false),
      ],
      'bootstrap-state': [object('bootstrap state', `${bootstrap}/terraform.tfstate`, true)],
      'saved-plans': [
        object('saved plan', `plans/${env}/separation-check/made-up`, false),
        object('apply output', `plans/${env}/separation-check/apply.txt`, false),
      ],
      'released-bundles': [
        object('released bundle', `builds/${env}/separation-check.tar.gz`, false),
        object('released-version record', `builds/${env}/live.json`, true),
      ],
      'amazon-entries': AMAZON_ENTRIES.map((name) => parameter(`amazon/${name}`)),
      'test-user-entries': ['1', '2'].map((number) => parameter(`test-users/${number}`)),
      tables: TABLES.map((table) => {
        const arn = `arn:aws:dynamodb:${regional}:table/${prefix}-${table}`;
        return {
          label: `${prefix}-${table}`,
          settings: arn,
          inside: arn,
          there: () => works(['dynamodb', 'describe-table', '--table-name', `${prefix}-${table}`]),
        };
      }),
      'web-buckets': [bucketTarget('web bucket', `${prefix}-web-`, 'separation-check')],
      'files-buckets': [bucketTarget('files bucket', `${prefix}-files-`, 'separation-check')],
      'shared-bucket': [sharedTarget(env)],
      'recovery-bucket': [
        bucketTarget('recovery bucket', `${prefix}-recovery-`, 'exports/separation-check'),
      ],
      functions: functionsOf(env).map((name) => ({
        label: name,
        settings: `arn:aws:lambda:${regional}:function:${name}`,
        there: () => works(['lambda', 'get-function-configuration', '--function-name', name]),
      })),
      'function-roles': functionRolesOf(env).map(role),
      boundary: [policy(`${prefix}-boundary`)],
      'log-groups': [
        ...functionsOf(env).map((name) => logGroup(`/aws/lambda/${name}`)),
        logGroup(`/aws/apigateway/${prefix}-api`),
      ],
      alarms: [
        {
          label: `${prefix}-api-5xx`,
          settings: `arn:aws:cloudwatch:${regional}:alarm:${prefix}-api-5xx`,
          there: () =>
            (read<{ MetricAlarms?: unknown[] }>([
              'cloudwatch',
              'describe-alarms',
              '--alarm-names',
              `${prefix}-api-5xx`,
            ])?.MetricAlarms?.length ?? 0) > 0,
        },
      ],
      schedules: schedulesOf(env).map((name) => ({
        label: name,
        settings: `arn:aws:scheduler:${regional}:schedule/default/${name}`,
        there: () => works(['scheduler', 'get-schedule', '--name', name]),
      })),
      'alert-topic': [
        {
          label: `${prefix}-alerts`,
          settings: `arn:aws:sns:${regional}:${prefix}-alerts`,
          there: () =>
            works([
              'sns',
              'get-topic-attributes',
              '--topic-arn',
              `arn:aws:sns:${regional}:${prefix}-alerts`,
            ]),
        },
      ],
      'ci-roles': CI_ROLES[env].map((name) => role(`${PROJECT}-${name}`)),
      'ci-policies': CI_POLICIES[env].map((name) => policy(`${PROJECT}-${name}`)),
      fences: [policy(`${PROJECT}-${FENCES[env]}`)],
      'edge-function': [
        {
          label: `${prefix}-path-rewrite`,
          settings: `arn:aws:cloudfront::${account}:function/${prefix}-path-rewrite`,
          there: () =>
            works(['cloudfront', 'describe-function', '--name', `${prefix}-path-rewrite`]),
        },
      ],
      certificate: [
        {
          label: DOMAINS[env],
          settings: certificate?.CertificateArn ?? 'absent',
          there: () => certificate !== undefined,
        },
      ],
      'analytics-bucket': [
        bucketTarget('analytics bucket', `${prefix}-analytics-`, 'exports/separation-check'),
      ],
      'analytics-catalog': ['people', 'courses'].map((table) => ({
        label: `${table}_items`,
        settings: `arn:aws:glue:${regional}:table/${database}/${table}_items`,
        there: () =>
          analytics.there() &&
          works(['glue', 'get-table', '--database-name', database, '--name', `${table}_items`]),
      })),
      'analytics-workgroup': [
        {
          label: `${prefix}-analytics`,
          settings: `arn:aws:athena:${regional}:workgroup/${prefix}-analytics`,
          there: () => works(['athena', 'get-work-group', '--work-group', `${prefix}-analytics`]),
        },
      ],
    };
  };

  const tagsOf = (env: Environment) => ({
    'aws:ResourceTag/project': PROJECT,
    'aws:ResourceTag/environment': env,
  });
  /** The certificate is found by its name only, so its own tags are read. */
  const certificateTags = (arn: string) =>
    Object.fromEntries(
      (
        read<{ Tags?: { Key: string; Value: string }[] }>(
          ['acm', 'list-tags-for-certificate', '--certificate-arn', arn],
          CERTIFICATE_REGION,
        )?.Tags ?? []
      ).map(({ Key, Value }) => [`aws:ResourceTag/${Key}`, Value]),
    );
  /** Whatever else a statement asks for, as favourably to the role as it can be. */
  const favourable = (env: Environment) => ({
    'aws:RequestTag/project': PROJECT,
    'aws:RequestTag/environment': env,
    'iam:PermissionsBoundary': iamArn(account, 'policy', `${PROJECT}-${env}-boundary`),
    'iam:PassedToService': 'lambda.amazonaws.com',
    'lambda:Principal': 'apigateway.amazonaws.com',
    's3:if-none-match': '*',
    's3:prefix': 'files/separation-check',
  });

  const questions: Question[] = [];
  const missing: string[] = [];
  const fenced = (env: Environment) => {
    const id = environmentIds[env];
    const api = `arn:aws:apigateway:${REGION}::/apis/${id.api}`;
    const cloudfront = `arn:aws:cloudfront::${account}:`;
    return {
      api: [
        api,
        `arn:aws:apigateway:${REGION}::/tags/${api}`,
        `arn:aws:apigateway:${REGION}::/tags/${encodeURIComponent(api)}`,
      ],
      user_pool: [`arn:aws:cognito-idp:${REGION}:${account}:userpool/${id.user_pool}`],
      distribution: [`${cloudfront}distribution/${id.distribution}`],
      access_control: [`${cloudfront}origin-access-control/${id.access_control}`],
      header_policy: [`${cloudfront}response-headers-policy/${id.header_policy}`],
    } satisfies Record<keyof EnvironmentIds, string[]>;
  };

  const all: Record<Environment, Record<string, Target[]>> = {
    dev: targetsOf('dev'),
    prod: targetsOf('prod'),
  };
  for (const env of ['dev', 'prod'] as const) {
    for (const [kind, { in: environments }] of Object.entries(ACTIONS.kinds)) {
      if (!environments.includes(env)) continue;
      for (const target of all[env][kind] ?? []) {
        if (!target.there()) missing.push(`${kind} (${env}): ${target.label}`);
      }
    }
  }

  // Each role of one environment against the other's things.
  for (const [own, other] of [
    ['dev', 'prod'],
    ['prod', 'dev'],
  ] as const) {
    for (const name of CI_ROLES[own]) {
      const role = `${PROJECT}-${name}`;
      for (const [thing, arns] of Object.entries(fenced(other))) {
        questions.push({
          role,
          actions: ACTIONS.fence[thing as keyof EnvironmentIds],
          resources: arns.map((arn) => ({
            arn,
            label: `${thing.replace('_', ' ')} (${other})`,
          })),
          context: { ...favourable(own), ...tagsOf(other) },
          need: 'explicitDeny',
        });
      }
      for (const [kind, { in: environments, settings, inside }] of Object.entries(ACTIONS.kinds)) {
        if (!environments.includes(other)) continue;
        for (const [part, actions] of [
          ['settings', settings],
          ['inside', inside],
        ] as const) {
          if (!actions) continue;
          const targets = all[other][kind] ?? [];
          if (targets.length === 0) missing.push(`${kind} (${other})`);
          const resources = targets.map((target) => ({
            arn: target[part]!,
            label: `${target.label} (${other})`,
          }));
          questions.push({
            role,
            actions,
            resources,
            context: {
              ...favourable(own),
              ...(kind === 'certificate' ? certificateTags(resources[0]!.arn) : tagsOf(other)),
            },
            need: 'denied',
          });
        }
      }
    }
  }

  // Each function role against the other environment's data and functions.
  for (const [own, other] of [
    ['dev', 'prod'],
    ['prod', 'dev'],
  ] as const) {
    const these = all[other];
    const at = (kind: string, part: 'settings' | 'inside') =>
      (these[kind] ?? []).map((target) => ({
        arn: target[part]!,
        label: `${target.label} (${other})`,
      }));
    const logs = at('log-groups', 'inside');
    const groups = [
      { actions: ACTIONS.functionRoles.tables, resources: at('tables', 'inside') },
      { actions: ACTIONS.functionRoles.files, resources: at('files-buckets', 'settings') },
      { actions: ACTIONS.functionRoles.fileObjects, resources: at('files-buckets', 'inside') },
      { actions: ACTIONS.functionRoles.fileObjects, resources: at('shared-bucket', 'inside') },
      {
        actions: ACTIONS.functionRoles.userPool,
        resources: [{ arn: fenced(other).user_pool[0]!, label: `user pool (${other})` }],
      },
      { actions: ACTIONS.functionRoles.functions, resources: at('functions', 'settings') },
      { actions: ACTIONS.functionRoles.logs, resources: logs },
    ];
    for (const role of functionRolesOf(own)) {
      for (const group of groups) {
        questions.push({
          role,
          ...group,
          context: { ...favourable(own), ...tagsOf(other) },
          need: 'denied',
        });
      }
    }
  }

  /** What one question's answer shows to be wrong. */
  const wrong = ({ role, actions, resources, context, need }: Question): string[] => {
    interface Answer {
      IsTruncated?: boolean;
      Marker?: string;
      EvaluationResults?: {
        EvalActionName: string;
        EvalResourceName?: string;
        EvalDecision?: string;
        ResourceSpecificResults?: { EvalResourceName: string; EvalResourceDecision: string }[];
      }[];
    }
    const results: NonNullable<Answer['EvaluationResults']> = [];
    const requests = [
      actions.filter((action) => !ASKED_APART.includes(action)),
      actions.filter((action) => ASKED_APART.includes(action)),
    ].filter((names) => names.length > 0);
    for (const names of requests) {
      let marker: string | undefined;
      do {
        const page = read<Answer>([
          'iam',
          'simulate-principal-policy',
          '--policy-source-arn',
          iamArn(account, 'role', role),
          '--action-names',
          ...names,
          '--resource-arns',
          ...resources.map((resource) => resource.arn),
          '--context-entries',
          JSON.stringify(
            Object.entries(context).map(([ContextKeyName, value]) => ({
              ContextKeyName,
              ContextKeyValues: [value],
              ContextKeyType: 'string',
            })),
          ),
          '--no-paginate',
          ...(marker ? ['--marker', marker] : []),
        ]);
        if (!page) return [`unclear  ${role}: the simulator did not answer`];
        results.push(...(page.EvaluationResults ?? []));
        marker = page.IsTruncated ? page.Marker : undefined;
      } while (marker);
    }

    const found: string[] = [];
    for (const action of actions) {
      const ofAction = results.filter((result) => result.EvalActionName === action);
      for (const { arn, label } of resources) {
        // IAM's summary shows only the strictest answer, so each resource's own is read.
        const decisions = ofAction.flatMap((result) => {
          const own = result.ResourceSpecificResults?.filter((r) => r.EvalResourceName === arn);
          if (own?.length) return own.map((r) => r.EvalResourceDecision);
          const alone = resources.length === 1 && result.EvalResourceName === arn;
          return alone && result.EvalDecision ? [result.EvalDecision] : [];
        });
        const line = (word: string) => `${word}  ${role}  ${action}  ${label}`;
        if (decisions.length === 0) found.push(line('unclear'));
        else if (decisions.includes('allowed')) found.push(line('ALLOWED'));
        else if (need === 'explicitDeny' && !decisions.every((d) => d === 'explicitDeny')) {
          found.push(line('not explicitly denied'));
        }
      }
    }
    return found;
  };

  let answers = questions.map((question) => ({ question, problems: wrong(question) }));
  const started = deps.now();
  // IAM needs time after a change, so what failed is asked again for up to a minute.
  while (answers.some((a) => a.problems.length > 0) && deps.now() - started < 60_000) {
    await deps.sleep(10_000);
    answers = answers.map((answer) =>
      answer.problems.length === 0
        ? answer
        : { question: answer.question, problems: wrong(answer.question) },
    );
  }

  const providers = read<{ Providers?: { ProviderName: string }[] }>([
    'cognito-idp',
    'list-identity-providers',
    '--user-pool-id',
    environmentIds.prod.user_pool,
  ])?.Providers;
  if (!providers) return failed('Could not list the sign-in providers.');
  deps.log(
    'Amazon sign-in provider (prod): ' +
      (providers.some((p) => p.ProviderName === PROVIDER) ? 'there' : 'not there yet'),
  );

  for (const what of missing) deps.log(`could not be found: ${what}`);
  const problems = [...new Set(answers.flatMap((a) => a.problems))];
  for (const problem of problems) deps.log(problem);
  if (missing.length > 0 || problems.length > 0) {
    return failed(`${missing.length} missing, ${problems.length} wrong answers.`);
  }
  deps.log(`Separation check, part B: passed (${questions.length} questions).`);
  return 'pass';
}

// ---------------------------------------------------------------------------------------
// Run as a command
// ---------------------------------------------------------------------------------------

/** GitHub gives a job with "id-token: write" the means to ask for its identity token. */
async function githubToken(): Promise<string> {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const secret = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !secret) return '';
  const answer = await fetch(`${url}&audience=sts.amazonaws.com`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  return ((await answer.json()) as { value?: string }).value ?? '';
}

async function main(): Promise<void> {
  const what = parseArgs(process.argv.slice(2));
  const root = fileURLToPath(new URL('..', import.meta.url));
  const spawn = (command: string, args: string[]) => {
    const result = spawnSync(command, args, {
      cwd: root,
      encoding: 'utf8',
      timeout: 60_000,
      // AWS's error text holds the account ID, so it is never passed on.
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  };
  const log = (line: string) => console.log(line);

  if (what.part === 'B') {
    if (process.env.CI || process.env.GITHUB_ACTIONS) {
      throw new Error('Part B is run on your own computer, never in CI.');
    }
    const outcome = await partB({
      run: (command, args) => spawn(command, args),
      log,
      now: Date.now,
      sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    });
    if (outcome !== 'pass') process.exitCode = 1;
    return;
  }

  const bucket = process.env.STATE_BUCKET;
  if (!bucket) throw new Error('STATE_BUCKET is not set.');
  const folder = mkdtempSync(join(tmpdir(), 'hs-separation-'));
  try {
    writeFileSync(join(folder, 'empty'), '');
    const passed = await attempts({
      job: what.job,
      bucket,
      folder,
      aws: (args) => spawn('aws', args),
      token: githubToken,
      log,
    });
    if (!passed) process.exitCode = 1;
  } finally {
    // What a read fetched, if one was allowed, goes with the folder.
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
