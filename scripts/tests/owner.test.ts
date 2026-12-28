// The one place the owner's commands read which environment they act on, and ask for
// production's name before they change it (docs/specs/014-production, contracts/commands.md).
// Nothing real is run.
import { describe, expect, it } from 'vitest';
import {
  confirmProduction,
  NEVER_PROD,
  refuseProduction,
  toEnvironment,
  type Asking,
} from '../owner.ts';

function setup(over: Partial<Asking> = {}, answer = 'prod') {
  const questions: string[] = [];
  const logs: string[] = [];
  const deps: Asking = {
    env: {},
    isTTY: true,
    async ask(question) {
      questions.push(question);
      return answer;
    },
    log: (line) => logs.push(line),
    ...over,
  };
  return { deps, questions, logs };
}

describe('which environment', () => {
  it('knows dev and prod, and nothing else', () => {
    expect(toEnvironment('dev')).toBe('dev');
    expect(toEnvironment('prod')).toBe('prod');
    for (const word of [undefined, '', 'Prod', 'local', 'production']) {
      expect(toEnvironment(word)).toBeUndefined();
    }
  });

  it('refuses prod with the words of the contract, wherever it stands', () => {
    expect(NEVER_PROD).toBe('This command never runs on prod');
    expect(() => refuseProduction(['prod'], 'x')).toThrow(/This command never runs on prod$/);
    expect(() => refuseProduction(['dev', 'prod'], 'x')).toThrow(/never runs on prod/);
    expect(() => refuseProduction(['dev'], 'x')).not.toThrow();
  });
});

describe("asking for production's name", () => {
  it('says what will happen first, then asks for "prod"', async () => {
    const t = setup();
    await confirmProduction(t.deps, 'This changes things.');
    expect(t.logs.join('\n')).toContain('This changes things.');
    expect(t.questions).toHaveLength(1);
    expect(t.questions[0]).toContain('"prod"');
  });

  it.each(['', 'yes', 'y', 'dev', 'PROD', 'production'])('stops at "%s"', async (answer) => {
    const t = setup({}, answer);
    await expect(confirmProduction(t.deps, 'x')).rejects.toThrow(/Nothing was changed/);
  });

  it.each<[string, Partial<Asking>]>([
    ['in CI', { env: { CI: 'true' } }],
    ['in GitHub Actions', { env: { GITHUB_ACTIONS: 'true' } }],
    ['without a keyboard', { isTTY: false }],
  ])('refuses %s, and asks nothing', async (_case, over) => {
    const t = setup(over);
    await expect(confirmProduction(t.deps, 'x')).rejects.toThrow(/CI|terminal/);
    expect(t.questions).toEqual([]);
    expect(t.logs).toEqual([]);
  });
});
