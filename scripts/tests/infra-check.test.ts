import { describe, expect, it, vi } from 'vitest';
import { checkSteps, roots, runSteps, type Step } from '../infra-check.ts';

const steps = checkSteps('/repo');
const commandLines = steps.map((step) => [step.command, ...step.args].join(' '));
const tofuSubcommand = (step: Step) => step.args.find((arg) => !arg.startsWith('-'));

describe('checkSteps', () => {
  it('covers both bootstrap roots, dev, and prod', () => {
    expect(roots).toEqual([
      'infra/bootstrap',
      'infra/bootstrap/prod',
      'infra/envs/dev',
      'infra/envs/prod',
    ]);
    for (const root of roots) {
      expect(commandLines).toContain(`tofu -chdir=${root} validate -no-color`);
    }
  });

  it('checks formatting, runs the offline tests, tflint, and Trivy', () => {
    expect(commandLines).toContain('tofu fmt -check -recursive infra');
    // Bootstrap's rules, and each environment's settings (docs/specs/014-production).
    for (const root of roots) expect(commandLines).toContain(`tofu -chdir=${root} test -no-color`);
    expect(steps.some((step) => step.command === 'tflint')).toBe(true);
    const trivy = steps.find((step) => step.command === 'trivy');
    expect(trivy?.args).toEqual(expect.arrayContaining(['config', '--exit-code', '1', 'infra']));
  });

  it('never connects to a backend and never changes the lock files', () => {
    const inits = steps.filter((s) => s.command === 'tofu' && tofuSubcommand(s) === 'init');
    expect(inits).toHaveLength(roots.length);
    for (const init of inits) {
      expect(init.args).toContain('-backend=false');
      expect(init.args).toContain('-lockfile=readonly');
    }
  });

  // Agents may run these checks, so nothing here may change AWS or state (II.6).
  it('uses only OpenTofu commands that cannot change anything', () => {
    const used = steps.filter((s) => s.command === 'tofu').map(tofuSubcommand);
    expect(new Set(used)).toEqual(new Set(['fmt', 'init', 'validate', 'test']));
  });

  it('keeps its working files away from a real initialization', () => {
    for (const root of roots) {
      const forRoot = steps.filter((s) => s.args.includes(`-chdir=${root}`));
      const dirs = new Set(forRoot.map((s) => s.env?.TF_DATA_DIR?.replaceAll('\\', '/')));
      expect([...dirs]).toEqual([`/repo/dist/tofu-check/${root.replace('infra/', '')}`]);
    }
  });
});

describe('runSteps', () => {
  const two: Step[] = [
    { name: 'first', command: 'a', args: [] },
    { name: 'second', command: 'b', args: [] },
  ];

  it('runs every step and reports success', () => {
    const run = vi.fn(() => 0);
    expect(runSteps(two, run, () => {})).toEqual([]);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps going after a failure and names every failed step', () => {
    const run = vi.fn(() => 1);
    expect(runSteps(two, run, () => {})).toEqual(['first', 'second']);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('treats a tool that cannot start as a failure', () => {
    expect(
      runSteps(
        two.slice(0, 1),
        () => null,
        () => {},
      ),
    ).toEqual(['first']);
  });
});
