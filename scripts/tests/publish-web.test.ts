// The upload steps of web publishing, with stand-ins for the AWS CLI. What gets uploaded,
// in what order, and with which caching is tested in delivery.test.ts.
import { describe, expect, it } from 'vitest';
import { awsRunner, parseEnvironment, publishWeb, type Spawn } from '../publish-web.ts';

const signIn = {
  user_pool_id: { value: 'example-pool' },
  client_id: { value: 'example-client' },
  auth_domain: { value: 'https://example.auth.us-east-2.amazoncognito.com' },
};
const base = {
  region: { value: 'us-east-2' },
  sign_up: { value: 'open' },
  web_bucket: { value: 'hs-ssom-dev-web-example' },
  distribution_id: { value: 'EXAMPLE123' },
};

function run(
  outputs: Record<string, { value: unknown }>,
  failAt?: number,
  files = ['index.html', 'assets/app-1.js', 'config.json'],
  environment: 'dev' | 'prod' = 'dev',
) {
  const commands: string[][] = [];
  const written: string[] = [];
  const publish = () =>
    publishWeb({
      environment,
      distDir: '/build',
      files,
      outputs,
      writeConfig: (text) => {
        written.push(text);
        return '/tmp/generated-config.json';
      },
      aws: (args) => {
        commands.push(args);
        return commands.length === failAt ? 1 : 0;
      },
      log: () => {},
    });
  const lines = () => commands.map((args) => args.join(' '));
  return { publish, commands, lines, written };
}

describe('publishWeb', () => {
  it('uploads to the web bucket, then invalidates the cache', () => {
    const t = run(base);
    t.publish();
    expect(t.lines()[0]).toContain(
      's3 cp /build/assets/app-1.js s3://hs-ssom-dev-web-example/assets/app-1.js',
    );
    expect(t.lines()[1]).toContain('s3://hs-ssom-dev-web-example/index.html');
    expect(t.lines()[1]).toContain('--cache-control no-cache');
    expect(t.lines()[2]).toContain('cloudfront create-invalidation --distribution-id EXAMPLE123');
    expect(t.lines()).toHaveLength(3);
  });

  // The PDF reader's worker is a module file. A browser refuses to start a worker that is
  // not served as JavaScript, so its type is stated rather than guessed.
  it('uploads module files as JavaScript', () => {
    const t = run(base, undefined, ['index.html', 'assets/pdf.worker.min-1.mjs']);
    t.publish();
    const upload = t.lines().find((line) => line.includes('pdf.worker.min-1.mjs'));
    expect(upload).toContain('--content-type text/javascript; charset=utf-8');
  });

  // Old hashed files must stay, so pages that are already open keep working.
  it('never deletes or syncs', () => {
    const t = run({ ...base, ...signIn });
    t.publish();
    for (const args of t.commands) {
      expect(args).not.toContain('rm');
      expect(args).not.toContain('sync');
      expect(args).not.toContain('--delete');
    }
  });

  it('publishes the generated config.json, never the copy in the build folder', () => {
    const t = run({ ...base, ...signIn });
    t.publish();
    const uploads = t.lines().filter((line) => line.includes('/config.json '));
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toContain('s3 cp /tmp/generated-config.json');
    expect(t.lines().some((line) => line.includes('/build/config.json'))).toBe(false);
    expect(JSON.parse(t.written[0]!)).toMatchObject({ clientId: 'example-client' });
  });

  it.each(['open', 'closed'])('publishes that sign-up is %s', (signUp) => {
    const t = run({ ...base, ...signIn, sign_up: { value: signUp } });
    t.publish();
    expect(JSON.parse(t.written[0]!)).toMatchObject({ signUp });
  });

  it.each(['dev', 'prod'] as const)('publishes that the site is %s', (environment) => {
    const t = run({ ...base, ...signIn }, undefined, undefined, environment);
    t.publish();
    expect(JSON.parse(t.written[0]!)).toMatchObject({ environment });
  });

  it('uploads nothing when it is not said whether sign-up is open', () => {
    const { sign_up, ...rest } = { ...base, ...signIn };
    void sign_up;
    const t = run(rest);
    expect(t.publish).toThrow();
    expect(t.commands).toEqual([]);
  });

  it('writes no config.json while there are no sign-in outputs', () => {
    const t = run(base);
    t.publish();
    expect(t.written).toEqual([]);
    expect(t.lines().some((line) => line.includes('config.json'))).toBe(false);
  });

  it('uploads nothing when only some sign-in outputs exist', () => {
    const t = run({ ...base, client_id: signIn.client_id });
    expect(t.publish).toThrow();
    expect(t.commands).toEqual([]);
  });

  it('stops at the first failed upload, so index.html is not replaced', () => {
    const t = run(base, 1);
    expect(t.publish).toThrow(/assets\/app-1\.js/);
    expect(t.commands).toHaveLength(1);
  });

  it('fails if the cache cannot be invalidated', () => {
    expect(run(base, 3).publish).toThrow(/invalidat/);
  });

  it.each(['web_bucket', 'distribution_id'] as const)('needs the %s output', (name) => {
    const outputs: Record<string, { value: unknown }> = { ...base };
    delete outputs[name];
    const t = run(outputs);
    expect(t.publish).toThrow(name);
    expect(t.commands).toEqual([]);
  });
});

describe('parseEnvironment', () => {
  it.each(['dev', 'prod'])('accepts %s', (name) => expect(parseEnvironment([name])).toBe(name));

  it.each([[[]], [['bootstrap']], [['../x']], [['dev', 'x']], [['prod', 'dev']]])(
    'refuses %j',
    (args) => {
      expect(() => parseEnvironment(args)).toThrow(/publish-web\.ts dev\|prod/);
    },
  );
});

// The release logs are public, and the AWS CLI's error messages name the bucket and the
// distribution (FR-033).
describe('publishing production', () => {
  const BUCKET = 'hs-ssom-prod-web-0123456789';
  const DISTRIBUTION = 'E2EXAMPLE1234';
  const outputs = {
    ...base,
    ...signIn,
    sign_up: { value: 'closed' },
    web_bucket: { value: BUCKET },
    distribution_id: { value: DISTRIBUTION },
  };

  function publish(failing?: string, error = '') {
    const lines: string[] = [];
    const captured: boolean[] = [];
    const spawn: Spawn = (args, capture) => {
      captured.push(capture);
      const failed = failing !== undefined && args.includes(failing);
      return { status: failed ? 254 : 0, stdout: '', stderr: failed ? error : '' };
    };
    let thrown = '';
    try {
      publishWeb({
        environment: 'prod',
        distDir: '/build',
        files: ['index.html', 'assets/app-1.js'],
        outputs,
        writeConfig: () => '/tmp/config.json',
        aws: awsRunner('prod', spawn, (line) => lines.push(line)),
        log: (line) => lines.push(line),
      });
    } catch (caught) {
      thrown = (caught as Error).message;
    }
    return { text: [...lines, thrown].join('\n'), captured, thrown };
  }

  it('names no bucket or distribution when all goes well', () => {
    const { text, thrown } = publish();
    expect(thrown).toBe('');
    expect(text).toContain('uploaded index.html');
    expect(text).not.toContain(BUCKET);
    expect(text).not.toContain(DISTRIBUTION);
  });

  it.each([
    ['cp', 'PutObject'],
    ['create-invalidation', 'CreateInvalidation'],
  ])("says what failed in %s, and keeps AWS's message to itself", (command, operation) => {
    const error =
      `upload failed: index.html to s3://${BUCKET}/index.html An error occurred (AccessDenied) ` +
      `when calling the ${operation} operation: arn:aws:cloudfront::123456789012:distribution/${DISTRIBUTION}`;
    const { text, captured, thrown } = publish(command, error);
    expect(thrown).not.toBe('');
    expect(text).toContain(`${operation}, error AccessDenied`);
    for (const value of [BUCKET, DISTRIBUTION, '123456789012']) expect(text).not.toContain(value);
    // Nothing goes straight to the log.
    expect(captured.every(Boolean)).toBe(true);
  });

  it('withholds a message that it does not know', () => {
    const { text } = publish('cp', `Could not connect to https://${BUCKET}.s3.amazonaws.com/`);
    expect(text).toContain('withheld');
    expect(text).not.toContain(BUCKET);
  });

  it("leaves dev's output as it was", () => {
    const captured: boolean[] = [];
    awsRunner(
      'dev',
      (_args, capture) => {
        captured.push(capture);
        return { status: 0, stdout: '', stderr: '' };
      },
      () => {},
    )(['s3', 'cp']);
    expect(captured).toEqual([false]);
  });
});
