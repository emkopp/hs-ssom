// Finds the five things of each environment that a fence names: the API, user pool,
// distribution, access control, and header policy (docs/specs/014-production,
// contracts/access.md "How the IDs are found"). The production bootstrap uses it, and so
// will part B of the separation check.
//
// It only reads, with the sign-in of whoever runs it. The IDs are private: nothing here
// prints one, and no refusal names one.
//
// Dev's release can rename and relabel its own things, so a name alone is not trusted: the
// thing must also carry its environment's tags, or be used by the distribution that does.

export type Environment = 'dev' | 'prod';

export interface EnvironmentIds {
  api: string;
  user_pool: string;
  distribution: string;
  access_control: string;
  header_policy: string;
}

export interface Found {
  dev: EnvironmentIds;
  /** Null while production does not exist. */
  prod: EnvironmentIds | null;
}

export type Run = (
  command: string,
  args: string[],
  options?: { capture?: boolean },
) => { status: number | null; stdout: string };

const PROJECT = 'hs-ssom';
const REGION = 'us-east-2';
const KINDS: Record<keyof EnvironmentIds, string> = {
  api: 'API',
  user_pool: 'user pool',
  distribution: 'distribution',
  access_control: 'access control',
  header_policy: 'header policy',
};
const NAMES = { dev: 'dev', prod: 'production' };

interface Named {
  id: string;
  name: string;
}

interface Distribution extends Named {
  arn: string;
  accessControls: (string | undefined)[];
  headerPolicies: (string | undefined)[];
}

type Tags = Record<string, string | undefined>;

export function findEnvironmentIds(run: Run): Found {
  const aws = <T>(what: string, args: string[]): T => {
    const result = run('aws', [...args, '--region', REGION, '--output', 'json', '--no-cli-pager'], {
      capture: true,
    });
    if (result.status !== 0) throw new Error(`Could not read ${what} from AWS.`);
    return JSON.parse(result.stdout) as T;
  };

  // Every page is asked for here, one at a time, so that none can be missed.
  const list = <Page>(
    what: string,
    args: string[],
    tokenOption: string,
    read: (page: Page) => { items: Named[]; next: string | undefined },
  ): Named[] => {
    const all: Named[] = [];
    let token: string | undefined;
    do {
      const page = read(
        aws<Page>(what, [...args, '--no-paginate', ...(token ? [tokenOption, token] : [])]),
      );
      all.push(...page.items);
      token = page.next;
    } while (token);
    return all;
  };

  const apis = list<{
    Items?: { ApiId: string; Name: string; Tags?: Tags }[];
    NextToken?: string;
  }>('the APIs', ['apigatewayv2', 'get-apis'], '--next-token', (page) => ({
    items: (page.Items ?? []).map((item) => ({
      id: item.ApiId,
      name: item.Name,
      tags: item.Tags ?? {},
    })),
    next: page.NextToken,
  })) as (Named & { tags: Tags })[];

  const pools = list<{ UserPools?: { Id: string; Name: string }[]; NextToken?: string }>(
    'the user pools',
    ['cognito-idp', 'list-user-pools', '--max-results', '60'],
    '--next-token',
    (page) => ({
      items: (page.UserPools ?? []).map((item) => ({ id: item.Id, name: item.Name })),
      next: page.NextToken,
    }),
  );

  const distributions = list<{
    DistributionList: {
      IsTruncated?: boolean;
      NextMarker?: string;
      Items?: {
        Id: string;
        ARN: string;
        Comment: string;
        Origins?: { Items?: { OriginAccessControlId?: string }[] };
        DefaultCacheBehavior?: { ResponseHeadersPolicyId?: string };
        CacheBehaviors?: { Items?: { ResponseHeadersPolicyId?: string }[] };
      }[];
    };
  }>('the distributions', ['cloudfront', 'list-distributions'], '--marker', (page) => ({
    items: (page.DistributionList.Items ?? []).map((item) => ({
      id: item.Id,
      name: item.Comment,
      arn: item.ARN,
      accessControls: (item.Origins?.Items ?? []).map((origin) => origin.OriginAccessControlId),
      headerPolicies: [item.DefaultCacheBehavior, ...(item.CacheBehaviors?.Items ?? [])].map(
        (behaviour) => behaviour?.ResponseHeadersPolicyId,
      ),
    })),
    next: page.DistributionList.IsTruncated ? page.DistributionList.NextMarker : undefined,
  })) as Distribution[];

  const accessControls = list<{
    OriginAccessControlList: {
      IsTruncated?: boolean;
      NextMarker?: string;
      Items?: { Id: string; Name: string }[];
    };
  }>('the access controls', ['cloudfront', 'list-origin-access-controls'], '--marker', (page) => ({
    items: (page.OriginAccessControlList.Items ?? []).map((item) => ({
      id: item.Id,
      name: item.Name,
    })),
    next: page.OriginAccessControlList.IsTruncated
      ? page.OriginAccessControlList.NextMarker
      : undefined,
  }));

  const headerPolicies = list<{
    ResponseHeadersPolicyList: {
      NextMarker?: string;
      Items?: {
        ResponseHeadersPolicy: { Id: string; ResponseHeadersPolicyConfig: { Name: string } };
      }[];
    };
  }>(
    'the header policies',
    ['cloudfront', 'list-response-headers-policies', '--type', 'custom'],
    '--marker',
    (page) => ({
      items: (page.ResponseHeadersPolicyList.Items ?? []).map(({ ResponseHeadersPolicy }) => ({
        id: ResponseHeadersPolicy.Id,
        name: ResponseHeadersPolicy.ResponseHeadersPolicyConfig.Name,
      })),
      next: page.ResponseHeadersPolicyList.NextMarker,
    }),
  );

  /** The only thing with that exact name. Two are refused: neither is chosen. */
  const one = <T extends Named>(
    env: Environment,
    kind: keyof EnvironmentIds,
    items: T[],
    name: string,
  ): T | undefined => {
    const matches = items.filter((item) => item.name === name);
    if (matches.length > 1) {
      throw new Error(
        `There is more than one ${KINDS[kind]} with ${NAMES[env]}'s name (${env}). ` +
          'Neither is chosen.',
      );
    }
    return matches[0];
  };

  const checkTags = (env: Environment, kind: keyof EnvironmentIds, tags: Tags) => {
    if (tags.project !== PROJECT || tags.environment !== env) {
      throw new Error(
        `The ${KINDS[kind]} with ${NAMES[env]}'s name does not have the ${env} tags.`,
      );
    }
  };

  const find = (env: Environment): Partial<EnvironmentIds> => {
    const prefix = `${PROJECT}-${env}`;

    const api = one(env, 'api', apis, `${prefix}-api`);
    if (api) checkTags(env, 'api', api.tags);

    const pool = one(env, 'user_pool', pools, `${prefix}-users`);
    if (pool) {
      const { UserPool } = aws<{ UserPool: { UserPoolTags?: Tags } }>('a user pool', [
        'cognito-idp',
        'describe-user-pool',
        '--user-pool-id',
        pool.id,
      ]);
      checkTags(env, 'user_pool', UserPool.UserPoolTags ?? {});
    }

    const distribution = one(env, 'distribution', distributions, prefix);
    if (distribution) {
      const { Tags } = aws<{ Tags: { Items?: { Key: string; Value: string }[] } }>(
        "a distribution's tags",
        ['cloudfront', 'list-tags-for-resource', '--resource', distribution.arn],
      );
      checkTags(
        env,
        'distribution',
        Object.fromEntries((Tags.Items ?? []).map(({ Key, Value }) => [Key, Value])),
      );
    }

    const accessControl = one(env, 'access_control', accessControls, `${prefix}-web`);
    const headerPolicy = one(env, 'header_policy', headerPolicies, `${prefix}-security-headers`);
    // Neither can be tagged, so the tagged distribution has to use it.
    for (const [kind, thing, used] of [
      ['access_control', accessControl, distribution?.accessControls],
      ['header_policy', headerPolicy, distribution?.headerPolicies],
    ] as const) {
      if (thing && used && !used.includes(thing.id)) {
        throw new Error(`${NAMES[env]}'s (${env}) ${KINDS[kind]} is not used by its distribution.`);
      }
    }

    return {
      api: api?.id,
      user_pool: pool?.id,
      distribution: distribution?.id,
      access_control: accessControl?.id,
      header_policy: headerPolicy?.id,
    };
  };

  const missing = (ids: Partial<EnvironmentIds>) =>
    (Object.keys(KINDS) as (keyof EnvironmentIds)[]).filter((kind) => ids[kind] === undefined);
  const named = (kinds: (keyof EnvironmentIds)[]) => kinds.map((kind) => KINDS[kind]).join(', ');

  const dev = find('dev');
  if (missing(dev).length > 0) {
    throw new Error(`Could not find dev's ${named(missing(dev))}. Dev must have all five.`);
  }
  const prod = find('prod');
  const absent = missing(prod);
  if (absent.length > 0 && absent.length < Object.keys(KINDS).length) {
    throw new Error(
      `Production has only some of its five things, and no ${named(absent)}. ` +
        'Finish the release first.',
    );
  }
  return {
    dev: dev as EnvironmentIds,
    prod: absent.length === 0 ? (prod as EnvironmentIds) : null,
  };
}
