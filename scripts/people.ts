// OWNER ONLY for dev and prod: reads and changes people's records with your AWS sign-in
// (constitution II.6). Agents must not run this. See docs/operations.md "People" and
// docs/specs/014-production/contracts/commands.md.
//
//   npm run people -- dev import                every confirmed account gets a record
//   npm run people -- dev make-admin <address>
//   npm run people -- dev show <address>
//   npm run people -- dev delete <address>      everything kept about one person
//   npm run people -- dev without-account       records whose sign-in account is gone
//   npm run people -- local make-admin          for "npm run dev", with no AWS sign-in
//
// On prod, "import", "make-admin", "show", "delete", and "without-account" work too, and:
//
//   npm run people -- prod create-owner <address>   your account, while sign-up is closed
//   npm run people -- prod allow-amazon <address>   one new Amazon account, for 15 minutes
//
// Each command that changes prod first makes you type "prod", and a deletion on dev makes
// you type "delete". Set AWS_PROFILE first.
// What a deletion removes and what stays: docs/specs/015-open-sign-up/contracts/.
// Addresses are personal data: they are shown in your terminal and written to no file.
import {
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  ListUserPoolsCommand,
  ListUsersCommand,
  paginateListUsers,
} from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { isStaff, STATUSES } from '@hs-ssom/shared';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { normalizeEmail } from '../apps/api/src/data/approved-emails.ts';
import {
  createPeopleStore,
  type OwnerPeopleStore,
  type Person,
} from '../apps/api/src/data/people.ts';
import { createPersonDeletion, type Traces } from '../apps/api/src/data/person-delete.ts';
import { createPictureObjects } from '../apps/api/src/data/person-pictures.ts';
import {
  confirm,
  confirmProduction,
  findBucket,
  toEnvironment,
  type Environment,
} from './owner.ts';
import {
  chooseAccounts,
  createPersonAccounts,
  kindOfAccount,
  removeAccounts,
  type PersonAccounts,
  type SignInAccount,
} from './person-accounts.ts';

export type Command =
  | { target: Environment; action: 'import' }
  | { target: Environment; action: 'without-account' }
  | { target: Environment; action: 'make-admin' | 'show' | 'delete'; email: string }
  | { target: 'prod'; action: 'create-owner' | 'allow-amazon'; email: string }
  | { target: 'local'; action: 'make-admin' };

type Target = Command['target'];

export interface Account {
  userId: string;
  email: string;
}

/** A password account of production's user pool, as the owner's commands need it. */
export interface OwnerAccounts {
  /** The account that signs in with the address, or nothing. */
  find(
    email: string,
  ): Promise<{ userId: string; passwordWorks: boolean; verified: boolean } | undefined>;
  /** Makes one with the address verified. Cognito emails it a temporary password. */
  create(email: string): Promise<{ userId: string }>;
  /** Without this, resetting the password would not work. */
  verify(email: string): Promise<void>;
  exists(userId: string): Promise<boolean>;
}

/** What the deletion does to the tables. */
export type PersonDeletion = ReturnType<typeof createPersonDeletion>;

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  /** Asks for production's name, or for the word that a deletion needs. */
  ask(question: string): Promise<string>;
  openStore(
    target: Target,
  ): Pick<
    OwnerPeopleStore,
    | 'createIfAbsent'
    | 'get'
    | 'findByEmail'
    | 'makeAdministrator'
    | 'listByStatus'
    | 'allByEmail'
    | 'retire'
    | 'allowSignUp'
    | 'permitValid'
  >;
  /** The verified accounts in the environment's user pool. */
  confirmedAccounts(environment: Environment): Promise<Account[]>;
  /** Production's user pool. */
  ownerAccounts(): Promise<OwnerAccounts>;
  openDeletion(environment: Environment): Promise<PersonDeletion>;
  /** The environment's user pool, as a deletion needs it. */
  personAccounts(environment: Environment): Promise<PersonAccounts>;
  log(line: string): void;
  sleep(milliseconds: number): Promise<unknown>;
}

/**
 * Longer than the function that saves a picture may run. So a save that began before the
 * record was closed is over before anything is erased.
 */
const SAVES_END_AFTER = 15_000;

const USAGE =
  'Usage: npm run people -- dev|prod import|make-admin <address>|show <address>|' +
  'delete <address>|without-account, ' +
  'or: npm run people -- prod create-owner <address>|allow-amazon <address>, ' +
  'or: npm run people -- local make-admin';
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
// The address that the local server gives the people it records.
const LOCAL_ADDRESS = '@local.invalid';

export function parseCommand(args: string[]): Command {
  const [target, action, address, ...extra] = args;
  if (extra.length > 0) throw new Error(USAGE);

  const environment = toEnvironment(target);
  if (address === undefined) {
    if (environment && (action === 'import' || action === 'without-account')) {
      return { target: environment, action };
    }
    if (target === 'local' && action === 'make-admin') return { target, action };
    throw new Error(USAGE);
  }
  const email = () => {
    const normalized = normalizeEmail(address);
    if (!EMAIL.test(normalized)) throw new Error(`That is not an email address.\n${USAGE}`);
    return normalized;
  };
  if (environment && (action === 'make-admin' || action === 'show' || action === 'delete')) {
    return { target: environment, action, email: email() };
  }
  if (environment === 'prod' && (action === 'create-owner' || action === 'allow-amazon')) {
    return { target: environment, action, email: email() };
  }
  throw new Error(USAGE);
}

function checkEnvironment(deps: Deps): void {
  // Pipeline logs are public.
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('People are managed by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal, without redirecting output.');
  }
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
}

export async function runPeople(args: string[], deps: Deps): Promise<void> {
  try {
    await run(args, deps);
  } catch (error) {
    if (error instanceof Error && error.name === 'ResourceNotFoundException') {
      throw new Error(
        'The people table was not found. In dev and prod it exists after the release that ' +
          'creates it (also check that AWS_PROFILE and its Region are for this project). ' +
          'Locally, "npm run dev" creates it.',
        { cause: error },
      );
    }
    throw error;
  }
}

async function run(args: string[], deps: Deps): Promise<void> {
  const command = parseCommand(args);
  // The local database holds made-up data, so it needs no such care.
  if (command.target !== 'local') checkEnvironment(deps);
  const store = deps.openStore(command.target);

  if (command.target === 'local') {
    const people = [
      ...(await store.listByStatus('new')),
      ...(await store.listByStatus('approved')),
    ].filter((person) => person.email.endsWith(LOCAL_ADDRESS));
    if (people.length === 0) {
      throw new Error('Nobody is recorded yet. Run "npm run dev", sign in, then run this again.');
    }
    for (const { userId } of people) await store.makeAdministrator(userId, 'owner');
    deps.log(`Local administrators: ${people.length}.`);
    return;
  }

  if (command.action === 'import') {
    const accounts = await deps.confirmedAccounts(command.target);
    // On dev they could already use the site, so they keep that. On prod they are new: the
    // site then asks for their name, which puts them in the approval queue.
    const standing =
      command.target === 'prod'
        ? ({ status: 'new', roles: [] } as const)
        : ({ status: 'approved', roles: ['guest'] } as const);
    if (command.target === 'prod') {
      await confirmProduction(
        deps,
        `This adds a record, new and with no role, for each of the ${accounts.length} ` +
          'confirmed accounts that has none. Each person then signs in, gives their name, ' +
          'and waits for approval.',
      );
    }
    let added = 0;
    for (const account of accounts) {
      const { status, roles } = standing;
      if (await store.createIfAbsent({ ...account, status, roles: [...roles] })) added += 1;
    }
    deps.log(`Added ${added} of ${accounts.length} confirmed accounts. The others had a record.`);
    return;
  }

  if (command.action === 'create-owner') {
    await createOwner(command.email, store, deps);
    return;
  }
  if (command.action === 'allow-amazon') {
    await allowAmazon(command.email, store, deps);
    return;
  }

  if (command.action === 'delete') {
    await deletePerson(command.target, command.email, store, deps);
    return;
  }
  if (command.action === 'without-account') {
    await withoutAccount(command.target, store, deps);
    return;
  }

  const person = await store.findByEmail(command.email);
  if (!person) {
    throw new Error(
      'No record has that address. For an account made before records existed, run ' +
        `"npm run people -- ${command.target} import" first.`,
    );
  }
  if (command.action === 'make-admin') {
    if (command.target === 'prod') {
      await confirmProduction(deps, `This makes ${command.email} an administrator.`);
    }
    const changed = await store.makeAdministrator(person.userId, 'owner');
    deps.log(
      changed
        ? `${command.email} is now an administrator.`
        : `${command.email} is already an administrator.`,
    );
    return;
  }
  deps.log(`Address: ${person.email}`);
  deps.log(`Account ID: ${person.userId}`);
  deps.log(`Name: ${person.name ?? '(none)'}`);
  deps.log(`Status: ${person.status}`);
  deps.log(`Roles: ${person.roles.join(', ') || '(none)'}`);
  deps.log(`Recorded: ${person.createdAt}`);
  if (command.target === 'prod') {
    const valid = await store.permitValid(command.email);
    deps.log(`Sign-up permit: ${valid ? 'valid' : 'none'}`);
  }
}

type Store = ReturnType<Deps['openStore']>;

/**
 * The owner's account while sign-up is closed. Each step first looks at what is there, so a
 * run that stopped is finished by running it again.
 */
async function createOwner(email: string, store: Store, deps: Deps): Promise<void> {
  const accounts = await deps.ownerAccounts();
  await confirmProduction(
    deps,
    `This makes an account for ${email} if there is none, which emails it a temporary ` +
      'password, and a record that waits for approval. A record of an account that is gone ' +
      'is suspended and loses its roles.',
  );

  const account = await accounts.find(email);
  let userId = account?.userId;
  if (!account) {
    ({ userId } = await accounts.create(email));
    deps.log('Made the account. A temporary password was emailed to it.');
  } else if (!account.verified) {
    await accounts.verify(email);
    deps.log('Marked the address of the account as verified.');
  } else {
    deps.log('The account is there already.');
  }
  if (!userId) throw new Error('Cognito gave no ID for the account.');

  for (const older of await store.allByEmail(email)) {
    if (older.userId === userId || (await accounts.exists(older.userId))) continue;
    if (await store.retire(older.userId, 'owner')) {
      deps.log('Suspended an older record, whose account is gone, and took its roles.');
    }
  }

  const added = await store.createIfAbsent({ userId, email, status: 'waiting', roles: [] });
  deps.log(added ? 'Added the record.' : 'The record is there already.');
  deps.log(`Sign in with the emailed password, then: npm run people -- prod make-admin ${email}`);
}

/** Connecting Amazon to an account needs a record and a password that works. */
async function allowAmazon(email: string, store: Store, deps: Deps): Promise<void> {
  const account = await (await deps.ownerAccounts()).find(email);
  const person = (await store.allByEmail(email)).find((one) => one.userId === account?.userId);
  if (!account?.passwordWorks || !person) {
    throw new Error(
      'Refused: the address must belong to a person with a record and a password that works. ' +
        'Run create-owner, sign in with the emailed password, then run this again.',
    );
  }
  await confirmProduction(
    deps,
    `This lets one new Amazon account with ${email} be made in the next 15 minutes.`,
  );
  await store.allowSignUp(email);
  deps.log('Allowed for 15 minutes. Choose Continue with Amazon now, then connect it.');
}

/** What each kind is called, for one and for several. */
const NAMES: Record<keyof Traces | 'accounts', [string, string]> = {
  accounts: ['sign-in account', 'sign-in accounts'],
  records: ['record', 'records'],
  history: ['history entry', 'history entries'],
  completions: ['completion entry', 'completion entries'],
  pictures: ['picture', 'pictures'],
  profileLinks: ['set of profile links', 'sets of profile links'],
  classes: ['class membership', 'class memberships'],
  views: ['support view', 'support views'],
  requests: ['remembered request', 'remembered requests'],
  notes: ['note', 'notes'],
  reservations: ['reserved address', 'reserved addresses'],
  permits: ['permit to sign up', 'permits to sign up'],
  links: ['request to connect Amazon', 'requests to connect Amazon'],
  listed: ['entry on the old address list', 'entries on the old address list'],
};

type Counted = Partial<Record<keyof typeof NAMES, number>>;

const counted = (counts: Counted) =>
  Object.entries(counts)
    .filter(([, number]) => number > 0)
    .map(([kind, number]) => `${number} ${NAMES[kind as keyof typeof NAMES][number === 1 ? 0 : 1]}`)
    .join(', ');

const describeRecord = (person: Person) =>
  `${person.email}; name: ${person.name ?? '(none)'}; status: ${person.status}; ` +
  `roles: ${person.roles.join(', ') || '(none)'}; classes: ${person.placements.length}; ` +
  `since ${person.createdAt.slice(0, 10)}`;

const staffRole = (person: Person) => person.roles.filter((role) => isStaff([role])).join(', ');

/** The order of docs/specs/015-open-sign-up/contracts/deleting-a-person.md. */
async function deletePerson(
  target: Environment,
  email: string,
  store: Store,
  deps: Deps,
): Promise<void> {
  const pool = await deps.personAccounts(target);
  const deletion = await deps.openDeletion(target);
  const hasRecord = async (userId: string) => Boolean(await store.get(userId));
  const find = async () => {
    const records = await store.allByEmail(email);
    const byAddress = new Set(records.map((one) => one.userId));
    const accounts = await chooseAccounts(
      pool,
      email,
      records.map((one) => one.userId),
      hasRecord,
    );
    // The record of a chosen account goes too, whatever address it has.
    for (const { userId } of accounts.belong) {
      if (records.some((one) => one.userId === userId)) continue;
      const record = await store.get(userId);
      if (record) records.push(record);
    }
    return { records, byAddress, ...accounts };
  };

  const { records, byAddress, belong, others } = await find();
  for (const other of others) {
    const owner = await store.get(other.userId);
    deps.log(
      `Not touched: the account of ${owner?.email ?? other.email ?? other.username}, ` +
        'which shows this address from Amazon and belongs to someone else.',
    );
  }
  const staff = records.find((one) => isStaff(one.roles));
  if (staff) {
    throw new Error(`Refused: take the role ${staffRole(staff)} away on the site first.`);
  }

  const userIds = [...new Set([...records, ...belong].map((one) => one.userId))];
  const found = await deletion.look(userIds, email);
  if (belong.length === 0 && records.length === 0 && !counted({ ...found })) {
    deps.log(`Nothing is kept about ${email}.`);
    return;
  }
  for (const account of belong) deps.log(`Account: ${describeAccount(account)}`);
  for (const person of records) deps.log(`Record: ${describeRecord(person)}`);
  deps.log(`History entries: ${found.history}. Notes: ${found.notes}.`);
  const rest = counted({ ...found, records: 0, history: 0, notes: 0 });
  if (rest) deps.log(`Also: ${rest}.`);

  const what = `This deletes all of it for good. It cannot be undone.`;
  if (target === 'prod') await confirmProduction(deps, what);
  else {
    deps.log(what);
    await confirm(
      deps,
      'This changes dev.',
      'delete',
      'Stopped: "delete" was not typed. Nothing was changed.',
    );
  }

  const targets = userIds.map((userId) => ({
    userId,
    record: records.some((one) => one.userId === userId),
  }));
  // 1: refused from here on.
  for (const { userId, record } of targets) if (record) await deletion.close(userId);
  await savesToEnd(deps);
  const closed = await deletion.look(userIds, email);
  // What only an account leads to goes before the accounts do, or a run that stopped after
  // them would not find it again. With nothing of that kind, nothing is erased here, because
  // an erasure also takes what is kept under the address.
  const throughAccounts = targets.filter((one) => !byAddress.has(one.userId));
  if (throughAccounts.length > 0) await deletion.erase(throughAccounts, email);
  // 2: the sign-in.
  await removeAccounts(pool, belong);
  // 3 and 4: what the tables hold, and the record last.
  await deletion.erase(targets, email);
  // 5: everything is looked for again.
  const after = await deletion.look(userIds, email);
  const again = await find();
  // Each account that was to go is asked for by itself.
  const stayed = (await Promise.all(belong.map((one) => pool.get(one.username)))).filter(
    (one) => one !== undefined,
  );
  const accountsLeft = new Set([...stayed, ...again.belong].map((one) => one.username)).size;
  const newRecords = again.records.filter((one) => !userIds.includes(one.userId)).length;

  const removed: Counted = { accounts: belong.length - stayed.length };
  for (const kind of Object.keys(closed) as (keyof Traces)[]) {
    removed[kind] = closed[kind] - after[kind];
  }
  // Closing a record already takes the person out of their classes, so count from before it.
  removed.classes = found.classes - after.classes;
  deps.log(`Removed: ${counted(removed) || 'nothing'}.`);
  const left = counted({
    ...after,
    accounts: accountsLeft,
    records: after.records + newRecords,
  });
  sayLinksLeft(after, userIds, deps);
  if (left) {
    throw new Error(
      `Still there: ${left}. Someone may have signed up with the address meanwhile. ` +
        'Run this again to see what it is.',
    );
  }
  deps.log('Nothing is left.');
}

/**
 * The privacy box can be pressed while the deletion runs, which makes the links item again.
 * With the record gone, nothing leads to it, so running the command again would not find it:
 * the owner is told where it is.
 */
function sayLinksLeft(after: Traces, userIds: string[], deps: Deps): void {
  if (after.records > 0 || after.profileLinks === 0) return;
  deps.log(
    'Profile links were saved while this ran, and running it again will not find them. In ' +
      'the DynamoDB console, delete from the people table the item with the sort key LINKS ' +
      `under: ${userIds.map((userId) => `PERSON#${userId}`).join(', ')}.`,
  );
}

async function savesToEnd(deps: Deps): Promise<void> {
  deps.log('Waiting 15 seconds, so that anything they were saving has finished.');
  await deps.sleep(SAVES_END_AFTER);
}

const describeAccount = (account: SignInAccount) =>
  `${kindOfAccount(account)}; ${account.email ?? account.providerEmail ?? account.username}`;

/**
 * After a restore: records of people who were deleted, or whose account is gone for another
 * reason. No list of deleted people is kept, so the accounts decide.
 */
async function withoutAccount(target: Environment, store: Store, deps: Deps): Promise<void> {
  const pool = await deps.personAccounts(target);
  const deletion = await deps.openDeletion(target);
  const records = (await Promise.all(STATUSES.map((status) => store.listByStatus(status)))).flat();
  const ids = new Set((await pool.list()).map((one) => one.userId));
  const gone: Person[] = [];
  for (const person of records) {
    // The list can be behind, so a record that is not in it is asked for by itself.
    if (!ids.has(person.userId) && !(await pool.hasId(person.userId))) gone.push(person);
  }
  if (gone.length === 0) {
    deps.log('Every record has an account.');
    return;
  }
  deps.log(`Records with no sign-in account: ${gone.length}.`);
  for (const person of gone) deps.log(`  ${describeRecord(person)}`);
  if (target === 'prod') {
    await confirmProduction(deps, 'This asks about each of them, and deletes those you confirm.');
  }

  let left = 0;
  let unfinished = 0;
  for (const person of gone) {
    const { userId, email } = person;
    if (isStaff(person.roles)) {
      deps.log(`Not deleted: ${email}. Take the role away on the site first.`);
      left += 1;
      continue;
    }
    const answer = await deps.ask(`Delete ${describeRecord(person)}\n(yes/no) `);
    if (answer.trim() !== 'yes') {
      left += 1;
      continue;
    }
    // By ID, so that an account, record, or mark of someone else with the address stays.
    await deletion.close(userId);
    await savesToEnd(deps);
    await deletion.erase([{ userId, record: true }], email);
    const after = await deletion.look([userId], email);
    if (counted({ ...after })) {
      deps.log(`Still there for ${email}: ${counted({ ...after })}.`);
      sayLinksLeft(after, [userId], deps);
      left += 1;
      unfinished += 1;
    } else deps.log(`Deleted ${email}.`);
  }
  deps.log(`Records with no account that are left: ${left}.`);
  if (unfinished > 0) throw new Error('A deletion did not finish. Run this again.');
}

async function userPoolId(
  client: CognitoIdentityProviderClient,
  environment: Environment,
): Promise<string> {
  const name = `hs-ssom-${environment}-users`;
  const { UserPools = [] } = await client.send(new ListUserPoolsCommand({ MaxResults: 60 }));
  const pools = UserPools.filter((pool) => pool.Name === name);
  const id = pools.length === 1 ? pools[0]?.Id : undefined;
  if (!id) throw new Error(`Expected one user pool named ${name}. Check AWS_PROFILE.`);
  return id;
}

export function createOwnerAccounts(
  client: CognitoIdentityProviderClient,
  UserPoolId: string,
): OwnerAccounts {
  const valueOf = (attributes: { Name?: string; Value?: string }[] | undefined, name: string) =>
    attributes?.find((one) => one.Name === name)?.Value;
  return {
    async find(email) {
      try {
        const user = await client.send(new AdminGetUserCommand({ UserPoolId, Username: email }));
        const userId = valueOf(user.UserAttributes, 'sub');
        if (!userId) throw new Error('Cognito returned an account with no ID.');
        return {
          userId,
          passwordWorks: user.UserStatus === 'CONFIRMED' && user.Enabled === true,
          verified: valueOf(user.UserAttributes, 'email_verified') === 'true',
        };
      } catch (error) {
        if ((error as Error).name === 'UserNotFoundException') return undefined;
        throw error;
      }
    },
    async create(email) {
      const { User } = await client.send(
        new AdminCreateUserCommand({
          UserPoolId,
          Username: email,
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'email_verified', Value: 'true' },
          ],
          DesiredDeliveryMediums: ['EMAIL'],
        }),
      );
      const userId = valueOf(User?.Attributes, 'sub');
      if (!userId) throw new Error('Cognito returned an account with no ID.');
      return { userId };
    },
    async verify(email) {
      await client.send(
        new AdminUpdateUserAttributesCommand({
          UserPoolId,
          Username: email,
          UserAttributes: [{ Name: 'email_verified', Value: 'true' }],
        }),
      );
    },
    async exists(userId) {
      // The ID goes inside quotes in the filter, so it must not be able to end them.
      const quoted = userId.replace(/["\\]/g, '\\$&');
      const { Users = [] } = await client.send(
        new ListUsersCommand({ UserPoolId, Filter: `sub = "${quoted}"`, Limit: 1 }),
      );
      return Users.length > 0;
    },
  };
}

async function confirmedAccounts(environment: Environment): Promise<Account[]> {
  // The Region and sign-in come from the AWS profile.
  const client = new CognitoIdentityProviderClient({});
  try {
    const UserPoolId = await userPoolId(client, environment);
    const accounts: Account[] = [];
    for await (const page of paginateListUsers(
      { client },
      { UserPoolId, Filter: 'cognito:user_status = "CONFIRMED"' },
    )) {
      for (const user of page.Users ?? []) {
        const value = (name: string) => user.Attributes?.find((one) => one.Name === name)?.Value;
        const userId = value('sub');
        const email = value('email');
        if (userId && email) accounts.push({ userId, email });
      }
    }
    return accounts;
  } finally {
    client.destroy();
  }
}

async function main(): Promise<void> {
  let client: DynamoDBClient | undefined;
  let cognito: CognitoIdentityProviderClient | undefined;
  let s3: S3Client | undefined;
  try {
    await runPeople(process.argv.slice(2), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      openStore(target) {
        // Locally: DynamoDB Local with made-up credentials, which cannot reach AWS.
        client = new DynamoDBClient(
          target === 'local'
            ? {
                endpoint: 'http://127.0.0.1:8000',
                region: 'us-east-2',
                credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
              }
            : {},
        );
        return createPeopleStore({
          client: DynamoDBDocumentClient.from(client),
          tableName: `hs-ssom-${target}-people`,
        });
      },
      async ask(question) {
        const readline = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await readline.question(question);
        } finally {
          readline.close();
        }
      },
      confirmedAccounts,
      async ownerAccounts() {
        cognito = new CognitoIdentityProviderClient({});
        return createOwnerAccounts(cognito, await userPoolId(cognito, 'prod'));
      },
      async openDeletion(environment) {
        client ??= new DynamoDBClient({});
        s3 ??= new S3Client({});
        const bucket = await findBucket(s3, `hs-ssom-${environment}-shared-`);
        return createPersonDeletion({
          pictures: bucket === undefined ? undefined : createPictureObjects(s3, bucket),
          client: DynamoDBDocumentClient.from(client),
          peopleTable: `hs-ssom-${environment}-people`,
          notesTable: `hs-ssom-${environment}-notes`,
          approvedEmailsTable: `hs-ssom-${environment}-approved-emails`,
        });
      },
      async personAccounts(environment) {
        cognito ??= new CognitoIdentityProviderClient({});
        return createPersonAccounts(cognito, await userPoolId(cognito, environment));
      },
      log: (line) => console.log(line),
      sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    });
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  } finally {
    client?.destroy();
    cognito?.destroy();
    s3?.destroy();
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
