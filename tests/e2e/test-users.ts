// The two test users the owner created, and the address under test. Their sign-in details
// live only in Parameter Store (constitution VI.2), as JSON:
//   {"email":"...","password":"..."}
// The logs are public, so no message here ever includes what an entry holds.

export interface TestUser {
  email: string;
  password: string;
}

const PARAMETER_PATH = '/hs-ssom/dev/test-users';
/** What OpenTofu puts in a new entry (infra/modules/data/parameters.tf). */
const PLACEHOLDER = 'not-set';
const LOCAL_SITE = 'http://localhost:5173';

function parse(number: number, value: string | undefined): TestUser {
  if (value === undefined || value === PLACEHOLDER) {
    throw new Error(`Test user ${number} is not set up yet. See docs/setup.md.`);
  }
  let entry: unknown;
  try {
    entry = JSON.parse(value);
  } catch {
    // The parser's own message quotes the text it could not read, so it is dropped.
    entry = undefined;
  }
  const { email, password } = (entry ?? {}) as Partial<Record<keyof TestUser, unknown>>;
  // A log can hide only a single line.
  const usable = (field: unknown): field is string =>
    typeof field === 'string' && field !== '' && !/[\r\n]/.test(field);
  if (!usable(email) || !usable(password)) {
    throw new Error(`Test user ${number} is not in the expected format. See docs/setup.md.`);
  }
  return { email, password };
}

/**
 * A GitHub Actions "workflow command": GitHub then shows the value as *** in the rest of
 * the job's log. It reads "%25" as "%".
 */
const maskCommand = (value: string) => `::add-mask::${value.replaceAll('%', '%25')}`;

export async function readTestUsers(options: {
  readParameter: (name: string) => Promise<string | undefined>;
  /** Writes a line to the job log. Given only in GitHub Actions. */
  hideInLogs: ((line: string) => void) | undefined;
}): Promise<[TestUser, TestUser]> {
  const read = async (number: number) => {
    const user = parse(number, await options.readParameter(`${PARAMETER_PATH}/${number}`));
    // Hidden at once, before anything else can fail and print them.
    options.hideInLogs?.(maskCommand(user.email));
    options.hideInLogs?.(maskCommand(user.password));
    return user;
  };
  const users: [TestUser, TestUser] = [await read(1), await read(2)];
  const [first, second] = users.map((user) => user.email.trim().toLowerCase());
  if (first === second) {
    throw new Error('The two test users must have two different addresses. See docs/setup.md.');
  }
  return users;
}

/** The deployed site, or the local development site. */
export function siteUrl(value: string | undefined): string {
  const address = value?.replace(/\/+$/, '') ?? '';
  if (address !== LOCAL_SITE && !/^https:\/\/[^/]+$/.test(address)) {
    throw new Error(`Set E2E_BASE_URL to the site's https:// address, or to ${LOCAL_SITE}.`);
  }
  return address;
}
