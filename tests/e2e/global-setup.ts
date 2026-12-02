// Runs once, before any test: reads the two test users from Parameter Store with the
// signed-in AWS identity (in a release, the deploy role). It only reads.
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { readTestUsers, siteUrl } from './test-users.ts';

export default async function globalSetup() {
  // Checked first, so a wrong address fails before any password is read.
  siteUrl(process.env.E2E_BASE_URL);

  const client = new SSMClient({ region: 'us-east-2' });
  const users = await readTestUsers({
    async readParameter(name) {
      try {
        const command = new GetParameterCommand({ Name: name, WithDecryption: true });
        return (await client.send(command)).Parameter?.Value;
      } catch (error) {
        // AWS's message can name the account, so only the kind of error is passed on.
        // eslint-disable-next-line preserve-caught-error -- see above
        throw new Error(
          `A test user entry could not be read: ${(error as Error).name}. Check the AWS sign-in.`,
        );
      }
    },
    hideInLogs:
      process.env.GITHUB_ACTIONS === 'true'
        ? (line) => process.stdout.write(`${line}\n`)
        : undefined,
  });

  // The test processes start after this and inherit it. It stays in memory.
  process.env.E2E_TEST_USERS = JSON.stringify(users);
}
