// /support/architecture: how the site is built, in two diagrams with their design patterns
// (docs/specs/016-fast-tracks Story 3, contracts/pages.md "The Architecture page"). The words are
// the owner's: spec.md "Wording".
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Diagram, type Trace } from './diagram.tsx';
import { layoutDiagram } from './layout.ts';
import { useMeasure } from './measure.ts';
import { PatternsPanel } from './patterns-panel.tsx';
import { DIAGRAMS, GUIDE, type Diagram as DiagramSource } from './sources.ts';
import type { GradedPattern, Model } from './types.ts';
import './architecture.css';

/** "27 December 2026", as the privacy page writes a date. */
const CHECKED = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(GUIDE.date));

const endOf = (spec: string) => spec.split(':')[0] ?? '';

/** Each part's name, with what it connects to and from. */
function namesOf(model: Model): Map<string, string> {
  const title = (id: string) => model.nodes[id]?.title.join(' ') ?? id;
  const list = (ids: string[], words: string) =>
    ids.length ? ` ${words} ${ids.map(title).join(', ')}.` : '';
  const names = new Map(
    Object.entries(model.nodes).map(([id, node]) => {
      const out = model.edges.filter((edge) => endOf(edge.from) === id).map((e) => endOf(e.to));
      const into = model.edges.filter((edge) => endOf(edge.to) === id).map((e) => endOf(e.from));
      // The lines under a title are one phrase, wrapped to fit.
      const own = [title(id), node.sub?.join(' ')].filter(Boolean).join('. ');
      const optional = node.optional ? ' Optional.' : '';
      return [id, `${own}.${optional}${list(out, 'Connects to')}${list(into, 'Connected from')}`];
    }),
  );
  for (const item of model.controls.items) names.set(item.id, item.text);
  return names;
}

/** A part and everything joined to it. */
function traceOfPart(model: Model, part: string): Trace {
  const parts = new Set([part]);
  const flows = new Set<string>();
  for (const edge of model.edges) {
    const [from, to] = [endOf(edge.from), endOf(edge.to)];
    if (from !== part && to !== part) continue;
    flows.add(`${from}>${to}`);
    parts.add(from).add(to);
  }
  return { parts, flows };
}

function traceOfFlow(flow: string): Trace {
  return { parts: new Set(flow.split('>')), flows: new Set([flow]) };
}

/** A pattern's places: all of them, or the one pointed at in the list. */
function traceOfPattern(pattern: GradedPattern, only: number | null): Trace {
  const { sites = [], status } = pattern.assessment;
  const parts = new Set<string>();
  const flows = new Set<string>();
  sites.forEach((site, i) => {
    if (only !== null && only !== i) return;
    parts.add(site.mark);
    for (const id of site.nodes ?? []) parts.add(id);
    for (const flow of site.edges ?? []) {
      flows.add(flow);
      for (const id of flow.split('>')) parts.add(id);
    }
  });
  const marks = sites.map((site, i) => ({
    part: site.mark,
    number: i + 1,
    active: only === null || only === i,
  }));
  return { parts, flows, pattern: { status, marks } };
}

/** `code` in the guide's words is shown as code. */
const withCode = (text: string): ReactNode[] =>
  text.split('`').map((piece, i) => (i % 2 ? <code key={i}>{piece}</code> : piece));

function Steps() {
  return (
    <section className="arch-steps">
      <h2>Steps</h2>
      {GUIDE.groups.map((group) => (
        <div key={group.title}>
          <h3>{group.title}</h3>
          <ol start={group.steps[0]?.number}>
            {group.steps.map((step) => (
              <li key={step.number}>
                <b>{step.title}</b> {withCode(step.text)}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

/** One view: its diagram, its patterns, and its words. Switching views starts it afresh. */
function View({
  source,
  panel,
  onPanel,
}: {
  source: DiagramSource;
  panel: boolean;
  onPanel: () => void;
}) {
  const { model, lists, id } = source;
  const measure = useMeasure();
  const layout = useMemo(() => layoutDiagram(model, measure), [model, measure]);
  const names = useMemo(() => namesOf(model), [model]);
  const [listId, setListId] = useState(source.defaultList);
  const [part, setPart] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [site, setSite] = useState<number | null>(null);
  const [pointed, setPointed] = useState<{ part: string } | { flow: string } | null>(null);
  const picture = useRef<HTMLDivElement>(null);

  const list = lists.find((one) => one.id === listId) ?? lists[0]!;
  const pattern = panel ? list.patterns.find((one) => one.id === chosen) : undefined;

  // What was chosen is traced. Without a choice, what is pointed at is.
  const trace = pattern
    ? traceOfPattern(pattern, site)
    : part
      ? traceOfPart(model, part)
      : pointed
        ? 'part' in pointed
          ? traceOfPart(model, pointed.part)
          : traceOfFlow(pointed.flow)
        : null;

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The pattern first, then the part.
      if (chosen) setChosen(null);
      else setPart(null);
      setPointed(null);
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [chosen]);

  function choosePart(next: string) {
    setChosen(null);
    setPointed(null);
    setPart((now) => (now === next ? null : next));
  }

  function choosePattern(next: string) {
    setSite(null);
    setChosen((now) => (now === next ? null : next));
    // The diagram may be above the list, out of sight.
    if (chosen !== next) picture.current?.scrollIntoView?.({ block: 'nearest' });
  }

  const partName = part
    ? (model.nodes[part]?.short ?? model.controls.items.find((one) => one.id === part)?.short)
    : undefined;

  return (
    <div className={`arch-view${panel ? ' with-panel' : ''}`}>
      <div className="arch-scroll" ref={picture}>
        <Diagram
          layout={layout}
          title={model.title}
          names={names}
          trace={trace}
          chosen={part}
          onChoose={choosePart}
          onPoint={(to) => setPointed(to === null ? null : { part: to })}
          onPointFlow={(to) => setPointed(to === null ? null : { flow: to })}
        />
      </div>
      <div className="arch-panel">
        <button type="button" aria-expanded={panel} onClick={onPanel}>
          Design patterns
        </button>
        {panel && (
          <PatternsPanel
            lists={lists}
            list={list}
            onList={(next) => {
              setListId(next);
              setChosen(null);
            }}
            chosen={chosen}
            onChoose={choosePattern}
            onSite={setSite}
            part={part ? { id: part, name: partName ?? part, onClear: () => setPart(null) } : null}
          />
        )}
      </div>
      <div className="arch-words">{id === 'site' ? <Steps /> : <p>{model.description}</p>}</div>
    </div>
  );
}

export default function ArchitecturePage() {
  const [view, setView] = useState<DiagramSource['id']>('site');
  const [panel, setPanel] = useState(false);
  const source = DIAGRAMS.find((one) => one.id === view)!;

  return (
    <>
      <h1>Architecture</h1>
      <p>
        This is how the site is built on Amazon Web Services. It is here for learning. The diagrams
        show the dev site, where new versions are tried first, as it was on {CHECKED}. Production is
        a separate copy without the analytics.
      </p>
      <p>
        Choose any part of a diagram to trace its connections. The design patterns panel shows which
        cloud design patterns the site uses, and where.
      </p>
      <div className="arch-switch" role="group" aria-label="Diagram">
        {DIAGRAMS.map((one) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={one.id === view}
            onClick={() => setView(one.id)}
          >
            {one.label}
          </button>
        ))}
      </div>
      <View key={view} source={source} panel={panel} onPanel={() => setPanel((now) => !now)} />
    </>
  );
}
