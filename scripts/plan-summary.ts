// What a public log may say about an OpenTofu plan: resource addresses, actions, the names of
// attributes and outputs, and counts. It is built from "tofu show -json" by picking those out,
// never by removing values from text, so a value cannot slip through.
//
// It never says less about a change than it knows: anything it does not understand is an
// error, so that nothing is approved from a partial summary.

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const incomplete = () => new Error('The input is not a complete plan in OpenTofu JSON form.');

// A "for_each" key is part of the address. This project's keys are names from the code; one
// that looks like an email, ARN, host, account number, or ID is hidden all the same.
const PRIVATE_KEY =
  /@|arn:|amazonaws\.com|cloudfront\.net|amazoncognito\.com|\d{12}|[a-z]{2}-[a-z]+-\d_|[0-9a-f]{8}-[0-9a-f]{4}-|\b(?=[A-Z0-9]*\d)[A-Z0-9]{10,}\b/;

export function scrubAddress(address: string): string {
  return address.replace(/\["((?:[^"\\]|\\.)*)"\]/g, (whole, key: string) =>
    PRIVATE_KEY.test(key) ? '["(hidden)"]' : whole,
  );
}

/** Whether "after_unknown", or a like map of flags, marks anything. */
function marked(value: unknown): boolean {
  if (value === true) return true;
  return typeof value === 'object' && value !== null && Object.values(value).some(marked);
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const one = a as Record<string, unknown>;
  const two = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(one), ...Object.keys(two)]);
  return [...keys].every((key) => same(one[key], two[key]));
}

const field = (value: unknown, key: string): unknown => (isObject(value) ? value[key] : undefined);

/** The top-level names only: they come from the providers' schemas. Deeper keys can be data. */
function changedAttributes(change: Record<string, unknown>): string[] {
  const { before, after, after_unknown: unknown } = change;
  const names = new Set(
    [before, after, unknown].flatMap((value) => (isObject(value) ? Object.keys(value) : [])),
  );
  return [...names]
    .filter(
      (name) =>
        marked(field(unknown, name)) ||
        !same(field(before, name) ?? null, field(after, name) ?? null) ||
        !same(field(change.before_sensitive, name), field(change.after_sensitive, name)),
    )
    .sort();
}

type Verb = 'create' | 'read' | 'update' | 'destroy' | 'replace' | 'forget' | 'no-op';

const VERBS: Record<string, Verb> = {
  'no-op': 'no-op',
  create: 'create',
  read: 'read',
  update: 'update',
  delete: 'destroy',
  forget: 'forget',
  'delete,create': 'replace',
  'create,delete': 'replace',
  'create,forget': 'replace',
  'forget,create': 'replace',
};

function parseChange(entry: unknown) {
  if (!isObject(entry) || typeof entry.address !== 'string' || !isObject(entry.change)) {
    throw incomplete();
  }
  const { actions } = entry.change;
  if (!Array.isArray(actions)) throw incomplete();
  const verb = VERBS[actions.join()];
  if (verb === undefined) throw incomplete();
  return {
    // A deposed object is the old copy that an unfinished replacement left behind.
    address: `${scrubAddress(entry.address)}${entry.deposed ? ' (old copy)' : ''}`,
    previous:
      typeof entry.previous_address === 'string' ? scrubAddress(entry.previous_address) : undefined,
    reason:
      typeof entry.action_reason === 'string' && /^[a-z_]+$/.test(entry.action_reason)
        ? entry.action_reason
        : undefined,
    change: entry.change,
    forgets: actions.includes('forget'),
    verb,
  };
}

const line = (verb: string, what: string) => `  ${verb.padEnd(9)}${what}`;
const detail = (what: string) => `             ${what}`;

function describe(entry: ReturnType<typeof parseChange>): string[] {
  const { address, previous, change, verb, forgets, reason } = entry;
  const imported = Boolean(change.importing);
  if (verb === 'no-op') {
    return [
      ...(previous ? [line('move', `${previous} -> ${address}`)] : []),
      ...(imported ? [line('import', address)] : []),
    ];
  }
  const lines = [
    line(
      verb,
      verb === 'replace' && forgets
        ? `${address} (the old one is dropped from state, not destroyed)`
        : address,
    ),
  ];
  if (previous) lines.push(detail(`moved from ${previous}`));
  if (imported) lines.push(detail('imported'));
  if (reason) lines.push(detail(`reason: ${reason}`));
  if (verb === 'update' || verb === 'replace') {
    lines.push(detail(`attributes: ${changedAttributes(change).join(', ') || '(none named)'}`));
  }
  if (verb === 'replace' && Array.isArray(change.replace_paths)) {
    const forcing = new Set(
      change.replace_paths.flatMap((path: unknown) =>
        Array.isArray(path) && typeof path[0] === 'string' ? [path[0]] : [],
      ),
    );
    if (forcing.size > 0) lines.push(detail(`forces replacement: ${[...forcing].join(', ')}`));
  }
  return lines;
}

function parsePlan(plan: unknown) {
  // A new major version may mean something else by the same fields.
  if (!isObject(plan) || !/^1\.\d+$/.test(String(plan.format_version)) || plan.errored === true) {
    throw incomplete();
  }
  const resources = plan.resource_changes ?? (plan.planned_values ? [] : undefined);
  if (!Array.isArray(resources)) throw incomplete();
  return { plan, changes: resources.map(parseChange) };
}

/**
 * One line for each resource the plan changes, with its action and address only: what the
 * summary of a production release says. A move or an import changes nothing but is named.
 */
export function listPlanChanges(input: unknown): string[] {
  return parsePlan(input).changes.flatMap(({ verb, address, previous, change }) => {
    const moved = previous ? `${previous} -> ${address}` : address;
    if (verb !== 'no-op') return [line(verb, moved)];
    return [
      ...(previous ? [line('move', moved)] : []),
      ...(change.importing ? [line('import', address)] : []),
    ];
  });
}

/** The lines to print. Throws when the input is not a plan it fully understands. */
export function summarizePlan(input: unknown): string[] {
  const { plan, changes } = parsePlan(input);
  // Both are left out when there is nothing to say. Anything else in their place is not read
  // as "nothing".
  const { resource_drift: drifted = [], output_changes: outputChanges = {} } = plan;
  if (!Array.isArray(drifted) || !isObject(outputChanges)) throw incomplete();
  const drift = drifted.map(parseChange);
  const outputs = Object.entries(outputChanges).flatMap(([name, change]) => {
    const actions = field(change, 'actions');
    if (!Array.isArray(actions)) throw incomplete();
    const verb = VERBS[actions.join()];
    if (verb === undefined) throw incomplete();
    return verb === 'no-op' ? [] : [line(verb, name)];
  });

  const listed = changes.flatMap(describe);
  const outside = drift.flatMap(describe);
  const changedOutside =
    outside.length > 0 ? ['Changed outside OpenTofu (found while planning):', ...outside, ''] : [];
  if (listed.length === 0 && outputs.length === 0) return [...changedOutside, 'No changes.'];

  const count = (matches: (entry: (typeof changes)[number]) => boolean) =>
    changes.filter(matches).length;
  const totals = [
    `${count((c) => c.verb === 'create' || c.verb === 'replace')} to add`,
    `${count((c) => c.verb === 'update')} to change`,
    `${count((c) => c.verb === 'destroy' || (c.verb === 'replace' && !c.forgets))} to destroy`,
    `${count((c) => Boolean(c.change.importing))} to import`,
    `${count((c) => c.previous !== undefined)} to move`,
    `${count((c) => c.forgets)} to forget`,
  ];
  return [
    ...changedOutside,
    ...(listed.length > 0 ? ['Changes to resources:', ...listed] : []),
    ...(outputs.length > 0 ? ['Changes to outputs:', ...outputs] : []),
    `Plan: ${totals.join(', ')}.`,
  ];
}
