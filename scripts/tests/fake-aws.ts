// A stand-in for the AWS command, for the tests that find each environment's IDs
// (scripts/environment-ids.ts). Nothing real is run. Every ID is made up.

export type Env = 'dev' | 'prod';

interface Tagged {
  id: string;
  name: string;
  tags: Record<string, string>;
}

export interface World {
  apis: Tagged[];
  pools: Tagged[];
  distributions: (Tagged & { accessControls: string[]; headerPolicies: string[] })[];
  accessControls: { id: string; name: string }[];
  headerPolicies: { id: string; name: string }[];
  /** How many items one page holds. */
  pageSize: number;
}

export const tagsOf = (env: Env) => ({ project: 'hs-ssom', environment: env });

export const idsOf = (env: Env) => ({
  api: `${env}ApiId`,
  user_pool: `us-east-2_${env}PoolId`,
  distribution: `${env}DistributionId`,
  access_control: `${env}AccessControlId`,
  header_policy: `${env}HeaderPolicyId`,
});

/** A project in which the given environments have all five things. */
export function world(...envs: Env[]): World {
  const all: World = {
    apis: [],
    pools: [],
    distributions: [],
    accessControls: [],
    headerPolicies: [],
    pageSize: 10,
  };
  for (const env of envs) {
    const id = idsOf(env);
    const tags = tagsOf(env);
    all.apis.push({ id: id.api, name: `hs-ssom-${env}-api`, tags });
    all.pools.push({ id: id.user_pool, name: `hs-ssom-${env}-users`, tags });
    all.distributions.push({
      id: id.distribution,
      name: `hs-ssom-${env}`,
      tags,
      accessControls: [id.access_control],
      headerPolicies: [id.header_policy],
    });
    all.accessControls.push({ id: id.access_control, name: `hs-ssom-${env}-web` });
    all.headerPolicies.push({ id: id.header_policy, name: `hs-ssom-${env}-security-headers` });
  }
  return all;
}

/** Answers one "aws ..." command, as the AWS command would with --no-paginate. */
export function fakeAws(state: World, args: string[]): { status: number; stdout: string } {
  const [service, operation] = args;
  const value = (name: string) => {
    const at = args.indexOf(name);
    return at < 0 ? undefined : args[at + 1];
  };
  const page = <T>(items: T[], tokenOption: string) => {
    const start = Number(value(tokenOption) ?? 0);
    const end = start + state.pageSize;
    return { items: items.slice(start, end), next: end < items.length ? String(end) : undefined };
  };
  const reply = (body: unknown) => ({ status: 0, stdout: JSON.stringify(body) });

  switch (`${service} ${operation}`) {
    case 'apigatewayv2 get-apis': {
      const { items, next } = page(state.apis, '--next-token');
      return reply({
        Items: items.map((item) => ({ ApiId: item.id, Name: item.name, Tags: item.tags })),
        NextToken: next,
      });
    }
    case 'cognito-idp list-user-pools': {
      const { items, next } = page(state.pools, '--next-token');
      return reply({
        UserPools: items.map((item) => ({ Id: item.id, Name: item.name })),
        NextToken: next,
      });
    }
    case 'cognito-idp describe-user-pool': {
      const pool = state.pools.find((item) => item.id === value('--user-pool-id'));
      return reply({ UserPool: { Id: pool?.id, UserPoolTags: pool?.tags } });
    }
    case 'cloudfront list-distributions': {
      const { items, next } = page(state.distributions, '--marker');
      return reply({
        DistributionList: {
          IsTruncated: next !== undefined,
          NextMarker: next,
          Items: items.map((item) => ({
            Id: item.id,
            ARN: `arn:example:distribution/${item.id}`,
            Comment: item.name,
            Origins: {
              Items: [
                ...item.accessControls.map((id) => ({ OriginAccessControlId: id })),
                { OriginAccessControlId: '' },
              ],
            },
            DefaultCacheBehavior: { ResponseHeadersPolicyId: item.headerPolicies[0] },
            CacheBehaviors: {
              Items: item.headerPolicies.slice(1).map((id) => ({ ResponseHeadersPolicyId: id })),
            },
          })),
        },
      });
    }
    case 'cloudfront list-tags-for-resource': {
      const found = state.distributions.find((item) =>
        value('--resource')?.endsWith(`/${item.id}`),
      );
      const tags = Object.entries(found?.tags ?? {}).map(([Key, Value]) => ({ Key, Value }));
      return reply({ Tags: { Items: tags } });
    }
    case 'cloudfront list-origin-access-controls': {
      const { items, next } = page(state.accessControls, '--marker');
      return reply({
        OriginAccessControlList: {
          IsTruncated: next !== undefined,
          NextMarker: next,
          Items: items.map((item) => ({ Id: item.id, Name: item.name })),
        },
      });
    }
    case 'cloudfront list-response-headers-policies': {
      const { items, next } = page(state.headerPolicies, '--marker');
      return reply({
        ResponseHeadersPolicyList: {
          NextMarker: next,
          Items: items.map((item) => ({
            Type: 'custom',
            ResponseHeadersPolicy: {
              Id: item.id,
              ResponseHeadersPolicyConfig: { Name: item.name },
            },
          })),
        },
      });
    }
    default:
      return { status: 1, stdout: '' };
  }
}
