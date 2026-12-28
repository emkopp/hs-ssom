// One diagram, drawn from its layout. Every part is a button: pointing at it or focusing it
// traces its connections, and choosing it keeps them traced. Colors are in architecture.css:
// the Content Security Policy allows no styles inside the page.
import { Fragment, type KeyboardEvent } from 'react';
import type { Layout, Line } from './layout.ts';
import type { Status } from './types.ts';

/** What stands out. Without it, everything is shown alike. */
export interface Trace {
  parts: ReadonlySet<string>;
  /** Connections, as "FROM>TO". */
  flows: ReadonlySet<string>;
  /** For a chosen pattern: its grade, and its numbered places. */
  pattern?: { status: Status; marks: { part: string; number: number; active: boolean }[] };
}

// The space after each line keeps a part's words apart, as they are read in its name.
const lines = (all: Line[], anchor?: 'middle') =>
  all.map((line, i) => (
    <Fragment key={i}>
      <text className={`arch-${line.kind}`} x={line.x} y={line.y} textAnchor={anchor}>
        {line.text}
      </text>{' '}
    </Fragment>
  ));

const press = (act: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  act();
};

export function Diagram(props: {
  layout: Layout;
  title: string;
  /** The words for each part: what a screen reader says. */
  names: ReadonlyMap<string, string>;
  trace: Trace | null;
  chosen: string | null;
  onChoose: (part: string) => void;
  onPoint: (part: string | null) => void;
  /** The connection pointed at, as "FROM>TO". */
  onPointFlow: (flow: string | null) => void;
}) {
  const { layout, title, names, trace, chosen, onChoose, onPoint, onPointFlow } = props;
  const lit = (on: boolean) => (on ? ' hl' : '');
  const marked = new Set(
    trace?.pattern?.marks.filter((mark) => mark.active).map((mark) => mark.part),
  );

  const button = (id: string) => ({
    role: 'button',
    tabIndex: 0,
    'data-id': id,
    'aria-label': names.get(id),
    'aria-pressed': chosen === id,
    onClick: () => onChoose(id),
    onKeyDown: press(() => onChoose(id)),
    onMouseEnter: () => onPoint(id),
    onMouseLeave: () => onPoint(null),
    onFocus: () => onPoint(id),
    onBlur: () => onPoint(null),
  });

  /** Where a part's numbers go: its top left corner. */
  const corner = (id: string) =>
    layout.nodes.find((node) => node.id === id) ??
    layout.controls.chips.find((chip) => chip.id === id);

  const { controls, legend } = layout;
  const status = trace?.pattern ? ` arch-status-${trace.pattern.status}` : '';

  return (
    <svg
      className={`arch-picture${trace ? ' arch-focus' : ''}${status}`}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="group"
      aria-label={title}
    >
      <defs>
        {(['arch-head', 'arch-head-hl'] as const).map((id) => (
          <marker
            key={id}
            id={id}
            className={id}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path d="M0 0 10 5 0 10z" />
          </marker>
        ))}
      </defs>

      {layout.zones.map((zone, i) => (
        <g key={i} className={`arch-zone arch-zone-${zone.kind}`}>
          <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} rx={12} />
          {zone.badge && (
            <>
              <circle cx={zone.badge.x} cy={zone.badge.y} r={10} />
              <text
                className="arch-badge"
                x={zone.badge.x}
                y={zone.badge.y + 4}
                textAnchor="middle"
              >
                {zone.badge.text}
              </text>
            </>
          )}
          {lines(zone.lines)}
        </g>
      ))}

      {layout.edges.map((edge) => {
        const flow = `${edge.from}>${edge.to}`;
        const on = trace?.flows.has(flow) ?? false;
        return (
          <g
            key={flow}
            className={`arch-edge${edge.dashed ? ' dashed' : ''}${lit(on)}`}
            onMouseEnter={() => onPointFlow(flow)}
            onMouseLeave={() => onPointFlow(null)}
          >
            <path className="arch-hit" d={edge.d} />
            <path
              className="arch-line"
              d={edge.d}
              markerEnd={on ? 'url(#arch-head-hl)' : 'url(#arch-head)'}
            />
          </g>
        );
      })}

      {/* After every line, so that no line crosses a label. */}
      {layout.edges.map((edge) => {
        const flow = `${edge.from}>${edge.to}`;
        const { label } = edge;
        return (
          label && (
            <g key={flow} className={`arch-label${lit(trace?.flows.has(flow) ?? false)}`}>
              <rect x={label.x} y={label.y} width={label.w} height={label.h} rx={5} />
              {lines(label.lines, 'middle')}
            </g>
          )
        );
      })}

      {layout.nodes.map((node) => (
        <g
          key={node.id}
          className={`arch-node arch-${node.cls}${node.optional ? ' optional' : ''}${lit(trace?.parts.has(node.id) ?? false)}${marked.has(node.id) ? ' pat' : ''}`}
          {...button(node.id)}
        >
          <rect className="arch-card" x={node.x} y={node.y} width={node.w} height={node.h} rx={8} />
          <rect
            className="arch-accent"
            x={node.x + 7}
            y={node.y + 9}
            width={3.5}
            height={node.h - 18}
            rx={1.75}
          />
          {lines(node.lines)}
          {node.tag && (
            <g className="arch-tag">
              <rect x={node.tag.x} y={node.tag.y} width={node.tag.w} height={node.tag.h} rx={8} />
              {lines([node.tag.line], 'middle')}
            </g>
          )}
        </g>
      ))}

      <g className="arch-controls">
        <rect x={controls.x} y={controls.y} width={controls.w} height={controls.h} rx={10} />
        {lines([controls.title])}
        {controls.chips.map((chip) => (
          <g
            key={chip.id}
            className={`arch-chip${lit(trace?.parts.has(chip.id) ?? false)}${marked.has(chip.id) ? ' pat' : ''}`}
            {...button(chip.id)}
          >
            <rect x={chip.x} y={chip.y} width={chip.w} height={chip.h} rx={8} />
            {lines(chip.lines, 'middle')}
          </g>
        ))}
      </g>

      <g className="arch-legend" aria-hidden="true">
        <rect x={legend.x} y={legend.y} width={legend.w} height={legend.h} rx={10} />
        {legend.items.map((item, i) => (
          <g key={i} className={`arch-swatch arch-${item.swatch}`}>
            {item.swatch === 'flow' ? (
              <path
                className={item.dashed ? 'dashed' : undefined}
                d={`M${item.x},${item.y} H${item.x + 28}`}
                markerEnd="url(#arch-head)"
              />
            ) : (
              <rect
                className="arch-card"
                x={item.x + 3}
                y={item.y - 6.5}
                width={22}
                height={13}
                rx={3}
              />
            )}
            {lines([item.line])}
          </g>
        ))}
      </g>

      {trace?.pattern?.marks.map((mark) => {
        const at = corner(mark.part);
        // A part with several numbers has them side by side.
        const before = trace.pattern!.marks.filter(
          (other) => other.part === mark.part && other.number < mark.number,
        ).length;
        return (
          at && (
            <g
              key={mark.number}
              className={`arch-marker${mark.active ? '' : ' dim'}`}
              transform={`translate(${at.x + 14 + before * 24},${at.y - 1})`}
            >
              <circle r={11} />
              <text y={4} textAnchor="middle">
                {mark.number}
              </text>
            </g>
          )
        );
      })}
    </svg>
  );
}
