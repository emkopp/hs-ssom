// The Architecture page (docs/specs/016-fast-tracks Story 3, contracts/pages.md "The Architecture
// page").
import { abilitiesOf, type Me, type Role } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { layoutDiagram } from '../src/features/architecture/layout.ts';
import { DIAGRAMS } from '../src/features/architecture/sources.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const PATH = '/support/architecture';
const NO_ACCESS = 'You do not have access to this page.';
const [SITE, ANALYTICS] = DIAGRAMS;

let accountReply: () => Response;
const navigate = vi.fn<(url: string) => void>();
const withRole = (role: Role): Me =>
  me({ roles: [role], abilities: abilitiesOf({ status: 'approved', roles: [role] }) });

beforeEach(() => {
  accountReply = () => json(withRole('administrator'));
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) =>
      String(input).includes('/api/me') ? accountReply() : json(config),
    ),
  );
  signedIn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  document.title = '';
});

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [PATH] }), { navigate });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<App router={router} queryClient={queryClient} />);
}

const picture = () => screen.getByRole('group', { name: /^HS-SSOM/ });
const part = (start: string) =>
  within(picture()).getByRole('button', { name: new RegExp(`^${start}\\.`) });
const traced = () =>
  [...picture().querySelectorAll('.arch-node.hl')].map((one) => one.getAttribute('data-id')).sort();
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const ready = () => screen.findByRole('group', { name: /^HS-SSOM/ });

/** A node's name as the page's parts begin. */
const titled = (title: string[]) => title.join(' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('the layout', () => {
  const measure = (text: string) => text.length * 7;

  it.each(DIAGRAMS)('places every part and connection of the $id view', ({ model }) => {
    const layout = layoutDiagram(model, measure);
    expect(layout.nodes.map((one) => one.id)).toEqual(Object.keys(model.nodes));
    expect(layout.edges).toHaveLength(model.edges.length);
    expect(layout.zones).toHaveLength(model.zones.length);
    for (const edge of layout.edges)
      expect(edge.d).toMatch(/^M[-\d.]+,[-\d.]+ .*L[-\d.]+,[-\d.]+$/);
    for (const node of layout.nodes) {
      expect(node.lines.length).toBeGreaterThan(0);
      expect(node.h).toBeGreaterThanOrEqual(54);
    }
  });

  it('wraps words that are too long for a card onto more lines, and makes it taller', () => {
    const wide = layoutDiagram(SITE!.model, measure);
    const narrow = layoutDiagram(SITE!.model, (text) => text.length * 20);
    const lines = (of: typeof wide) => of.nodes.reduce((sum, node) => sum + node.lines.length, 0);
    expect(lines(narrow)).toBeGreaterThan(lines(wide));
  });
});

describe('the Architecture page', () => {
  it('has the owner’s words, with the date the diagrams were checked', async () => {
    open();
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Architecture' })).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toBe('Architecture · HS-SSOM'));
    expect(
      screen.getByText(
        'This is how the site is built on Amazon Web Services. It is here for learning. The ' +
          'diagrams show the dev site, where new versions are tried first, as it was on 27 ' +
          'December 2026. Production is a separate copy without the analytics.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Choose any part of a diagram to trace its connections. The design patterns panel shows ' +
          'which cloud design patterns the site uses, and where.',
      ),
    ).toBeTruthy();
  });

  it('draws every part and connection of both views, and names what each connects to', async () => {
    open();
    await ready();
    for (const diagram of [SITE!, ANALYTICS!]) {
      press(diagram.label);
      const { nodes, edges } = diagram.model;
      expect(picture().querySelectorAll('.arch-node')).toHaveLength(Object.keys(nodes).length);
      expect(picture().querySelectorAll('.arch-edge')).toHaveLength(edges.length);
      for (const [id, node] of Object.entries(nodes)) {
        const name = part(titled(node.title)).getAttribute('aria-label')!;
        for (const edge of edges) {
          const [from, to] = [edge.from.split(':')[0]!, edge.to.split(':')[0]!];
          if (from === id) expect(name).toMatch(/Connects to /);
          if (from === id) expect(name).toContain(nodes[to]!.title.join(' '));
          if (to === id) expect(name).toContain(nodes[from]!.title.join(' '));
        }
      }
    }
  });

  it('traces a chosen part, and clears it when chosen again or on Escape', async () => {
    open();
    await ready();
    const scheduler = () => part('EventBridge Scheduler');
    expect(traced()).toEqual([]);

    fireEvent.click(scheduler());
    expect(scheduler().getAttribute('aria-pressed')).toBe('true');
    expect(traced()).toEqual(['PROBE', 'SCHED']);
    // Another part pointed at changes nothing while one is chosen.
    fireEvent.mouseEnter(part('Amazon SNS'));
    expect(traced()).toEqual(['PROBE', 'SCHED']);
    fireEvent.click(scheduler());
    expect(traced()).toEqual([]);

    for (const key of ['Enter', ' ']) {
      fireEvent.keyDown(scheduler(), { key });
      expect(traced()).toEqual(['PROBE', 'SCHED']);
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(traced()).toEqual([]);
    }
  });

  it('traces a part for the moment it is pointed at or focused', async () => {
    open();
    await ready();
    fireEvent.mouseEnter(part('EventBridge Scheduler'));
    expect(traced()).toEqual(['PROBE', 'SCHED']);
    fireEvent.mouseLeave(part('EventBridge Scheduler'));
    expect(traced()).toEqual([]);
    fireEvent.focus(part('EventBridge Scheduler'));
    expect(traced()).toEqual(['PROBE', 'SCHED']);
    fireEvent.blur(part('EventBridge Scheduler'));
    expect(traced()).toEqual([]);
  });

  const panelButton = () => screen.getByRole('button', { name: 'Design patterns' });
  const patterns = () =>
    [...document.querySelectorAll('.arch-pattern-name')].map((one) => one.textContent);
  const listed = (diagram: typeof SITE, list: number) =>
    diagram!.lists[list]!.patterns.filter((one) => one.assessment.status !== 'na')
      .map((one) => one.name)
      .sort();

  it('opens and closes the patterns, with a switch between the two lists', async () => {
    open();
    await ready();
    expect(panelButton().getAttribute('aria-expanded')).toBe('false');
    expect(patterns()).toEqual([]);
    fireEvent.click(panelButton());
    expect(panelButton().getAttribute('aria-expanded')).toBe('true');
    expect([...patterns()].sort()).toEqual(listed(SITE, 0));
    press(/^Azure patterns/);
    expect([...patterns()].sort()).toEqual(listed(SITE, 1));
    expect(screen.queryByText('Not applicable')).toBeNull();
    fireEvent.click(panelButton());
    expect(patterns()).toEqual([]);
  });

  it('shows where a chosen pattern is, numbered, with its words and its link', async () => {
    open();
    await ready();
    fireEvent.click(panelButton());
    press(/^Path routing pattern/);
    const pattern = SITE!.lists[0]!.patterns.find((one) => one.id === 'api-routing-path')!;
    const { sites = [], check } = pattern.assessment;
    expect(sites).toHaveLength(2);
    const markers = () =>
      [...picture().querySelectorAll('.arch-marker')].map((one) => one.textContent);
    expect(markers()).toEqual(['1', '2']);
    expect(traced()).toContain('CF');
    expect(screen.getByText(pattern.summary)).toBeTruthy();
    for (const site of sites) expect(screen.getByText(site.text)).toBeTruthy();
    expect(screen.getByText(check!, { exact: false })).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Guidance from AWS' });
    expect(link.getAttribute('href')).toBe(pattern.url);
    expect(link.getAttribute('rel')).toBe('noopener');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(markers()).toEqual([]);
    expect(traced()).toEqual([]);
  });

  it('lists only a chosen part’s patterns', async () => {
    open();
    await ready();
    fireEvent.click(panelButton());
    press(/^Azure patterns/);
    const all = patterns().length;
    fireEvent.click(part('Amazon S3: course files'));
    expect(patterns().length).toBeGreaterThan(0);
    expect(patterns().length).toBeLessThan(all);
    press('Clear');
    expect(patterns()).toHaveLength(all);
  });

  it('switches to the analytics view, with its patterns and its description', async () => {
    open();
    await ready();
    expect(screen.getByRole('heading', { level: 2, name: 'Steps' })).toBeTruthy();
    fireEvent.click(panelButton());
    fireEvent.click(part('Amazon SNS'));
    press('ETL and analytics');
    expect(screen.getByRole('button', { name: 'ETL and analytics', pressed: true })).toBeTruthy();
    expect(screen.getByText(ANALYTICS!.model.description)).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Steps' })).toBeNull();
    expect(traced()).toEqual([]);
    expect([...patterns()].sort()).toEqual(listed(ANALYTICS, 0));
    press('Whole site');
    expect(screen.getByRole('heading', { level: 2, name: 'Steps' })).toBeTruthy();
    expect([...patterns()].sort()).toEqual(listed(SITE, 0));
  });

  it('has the numbered steps as text', async () => {
    open();
    await ready();
    const steps = document.querySelectorAll('.arch-steps li');
    expect(steps).toHaveLength(15);
    expect(steps[0]?.textContent).toMatch(/^Open the site\. The browser loads the React app/);
    // What the guide writes as code is shown as code, without its marks.
    expect(steps[4]?.querySelector('code')?.textContent).toBe('/api/*');
    expect(document.querySelector('.arch-steps')?.textContent).not.toContain('`');
  });
});

describe.each<Role>(['administrator', 'support'])('an approved %s', (role) => {
  it('may open it', async () => {
    accountReply = () => json(withRole(role));
    open();
    expect(await ready()).toBeTruthy();
  });
});

describe.each([
  ['a guest', () => withRole('guest')],
  ['a student', () => withRole('student')],
  ['a teacher', () => withRole('teacher')],
  ['a waiting person', () => me({ status: 'waiting', roles: ['administrator'] })],
])('%s', (_, account) => {
  it('is refused, and gets no diagram', async () => {
    accountReply = () => json(account());
    open();
    expect(await screen.findByText(NO_ACCESS)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Architecture' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: /^HS-SSOM/ })).toBeNull();
  });
});

describe('a visitor', () => {
  it('is asked to sign in first', async () => {
    sessionStorage.clear();
    open();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(screen.queryByRole('group', { name: /^HS-SSOM/ })).toBeNull();
  });
});
