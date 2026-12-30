// A stand-in for the AWS command, for part B of the separation check
// (scripts/separation-check.ts). Nothing real is run. Every ID is made up.
import { fakeAws, idsOf, world, type Env, type World } from './fake-aws.ts';

export const ACCOUNT = '000000000000';
export const STATE_BUCKET = 'hs-ssom-tfstate-0123456789';

export type Decision = 'allowed' | 'explicitDeny' | 'implicitDeny';

export interface Simulation {
  role: string;
  actions: string[];
  resources: string[];
  /** Context key to value. */
  context: Record<string, string>;
}

export interface Fake {
  world: World;
  run(command: string, args: string[]): { status: number; stdout: string };
  /** Every command that was run. */
  calls: string[][];
  simulations: Simulation[];
  /** A lookup whose command line holds one of these finds nothing. */
  missing: string[];
  decide(role: string, action: string, resource: string): Decision;
  /** Changes a simulator answer as a whole, after "decide". */
  reshape?: (answer: { EvaluationResults: Evaluation[] }) => unknown;
  providers: Env[];
  /** The environments whose shared bucket a release has made. */
  shared: Env[];
}

export interface Evaluation {
  EvalActionName: string;
  EvalResourceName: string;
  EvalDecision: Decision;
  ResourceSpecificResults?: { EvalResourceName: string; EvalResourceDecision: Decision }[];
}

const FENCED = (['dev', 'prod'] as const).flatMap((env) => Object.values(idsOf(env)));

export function separationFake(state: World = world('dev', 'prod')): Fake {
  const fake: Fake = {
    world: state,
    calls: [],
    simulations: [],
    missing: [],
    providers: ['dev'],
    shared: ['dev', 'prod'],
    // Nothing is allowed, and the fences deny the five things outright.
    decide: (_role, _action, resource) =>
      FENCED.some((id) => resource.includes(id)) ? 'explicitDeny' : 'implicitDeny',
    run(command, args) {
      fake.calls.push([command, ...args]);
      if (command !== 'aws') return { status: 1, stdout: '' };
      const [service, operation] = args;
      const value = (name: string) => {
        const at = args.indexOf(name);
        return at < 0 ? '' : args[at + 1]!;
      };
      const reply = (body: unknown) => ({ status: 0, stdout: JSON.stringify(body) });
      const line = args.join(' ');
      const gone = fake.missing.some((part) => line.includes(part));

      switch (`${service} ${operation}`) {
        case 'sts get-caller-identity':
          return reply({ Account: ACCOUNT });
        case 'iam simulate-principal-policy':
          // As AWS does: it answers InvalidInput to API Gateway's verbs and tag actions together.
          if (
            /\bapigateway:(GET|DELETE|PATCH|POST|PUT)\b/.test(line) &&
            /\bapigateway:(Tag|Untag)Resource\b/.test(line)
          ) {
            return { status: 254, stdout: '' };
          }
          return reply(simulate(fake, args));
        case 's3api list-buckets':
          return reply({
            Buckets: [
              STATE_BUCKET,
              ...['web', 'files', 'analytics'].map((kind) => `hs-ssom-dev-${kind}-111`),
              ...['web', 'files', 'recovery'].map((kind) => `hs-ssom-prod-${kind}-222`),
              ...fake.shared.map((env) => `hs-ssom-${env}-shared-333`),
              'some-other-bucket',
            ]
              .filter((name) => !fake.missing.some((part) => name.startsWith(part)))
              .map((Name) => ({ Name })),
          });
        case 's3api list-objects-v2':
          return reply(gone ? {} : { Contents: [{ Key: value('--prefix') }] });
        case 'logs describe-log-groups':
          return reply({
            logGroups: gone ? [] : [{ logGroupName: value('--log-group-name-prefix') }],
          });
        case 'cloudwatch describe-alarms':
          return reply({ MetricAlarms: gone ? [] : [{ AlarmName: value('--alarm-names') }] });
        case 'acm list-certificates':
          return reply({
            CertificateSummaryList: [
              { env: 'dev', DomainName: 'dev.hs-ssom.org' },
              { env: 'prod', DomainName: 'app.hs-ssom.org' },
            ]
              .filter(({ DomainName }) => !fake.missing.includes(DomainName))
              .map(({ env, DomainName }) => ({
                DomainName,
                CertificateArn: `arn:aws:acm:us-east-1:${ACCOUNT}:certificate/${env}-cert`,
              })),
          });
        case 'acm list-tags-for-certificate':
          return reply({
            Tags: [
              {
                Key: 'environment',
                Value: value('--certificate-arn').includes('prod-cert') ? 'prod' : 'dev',
              },
              { Key: 'project', Value: 'hs-ssom' },
            ],
          });
        case 'cognito-idp list-identity-providers':
          return reply({
            Providers: fake.providers.some((env) => value('--user-pool-id').includes(env))
              ? [{ ProviderName: 'LoginWithAmazon' }]
              : [],
          });
        case 'apigatewayv2 get-apis':
        case 'cognito-idp list-user-pools':
        case 'cognito-idp describe-user-pool':
        case 'cloudfront list-distributions':
        case 'cloudfront list-tags-for-resource':
        case 'cloudfront list-origin-access-controls':
        case 'cloudfront list-response-headers-policies':
          return fakeAws(fake.world, args);
        default:
          // Every other command only asks whether one thing is there.
          return gone ? { status: 254, stdout: '' } : reply({});
      }
    },
  };
  return fake;
}

function simulate(fake: Fake, args: string[]): unknown {
  const list = (name: string) => {
    const at = args.indexOf(name);
    const rest = args.slice(at + 1);
    const end = rest.findIndex((arg) => arg.startsWith('--'));
    return at < 0 ? [] : rest.slice(0, end < 0 ? rest.length : end);
  };
  const role = list('--policy-source-arn')[0]!.split('role/')[1]!;
  const actions = list('--action-names');
  const resources = list('--resource-arns');
  const entries = JSON.parse(list('--context-entries')[0] ?? '[]') as {
    ContextKeyName: string;
    ContextKeyValues: string[];
  }[];
  const context = Object.fromEntries(
    entries.map((entry) => [entry.ContextKeyName, entry.ContextKeyValues[0]!]),
  );
  fake.simulations.push({ role, actions, resources, context });

  const rank: Decision[] = ['allowed', 'implicitDeny', 'explicitDeny'];
  const answer = {
    EvaluationResults: actions.map((action): Evaluation => {
      const specific = resources.map((resource) => ({
        EvalResourceName: resource,
        EvalResourceDecision: fake.decide(role, action, resource),
      }));
      // IAM's summary shows only the strictest answer.
      const strictest = specific
        .map((item) => item.EvalResourceDecision)
        .sort((a, b) => rank.indexOf(b) - rank.indexOf(a))[0]!;
      return {
        EvalActionName: action,
        EvalResourceName: resources[0]!,
        EvalDecision: strictest,
        ResourceSpecificResults: specific,
      };
    }),
  };
  return fake.reshape ? fake.reshape(answer) : answer;
}
