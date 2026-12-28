// Where everything in a diagram goes. A plain function: the models give the place of every box
// and the route of every arrow, so this only wraps words to fit and joins the lines
// (docs/specs/016-fast-tracks research R1). It is given a way to measure text, because only a
// browser can.
import type { Box, Edge, Model, Node, Zone } from './types.ts';

/** The kinds of text in a diagram, each with its class in architecture.css. */
export type TextKind =
  | 'zone-title'
  | 'node-title'
  | 'node-sub'
  | 'edge-label'
  | 'controls-title'
  | 'controls-text'
  | 'legend-text'
  | 'tag-text';

/** How wide the words are, in the diagram's units. */
export type Measure = (text: string, kind: TextKind) => number;

export interface Line {
  x: number;
  /** The text's baseline. */
  y: number;
  text: string;
  kind: TextKind;
}

export interface PlacedNode extends Box {
  id: string;
  cls: Node['cls'];
  optional: boolean;
  lines: Line[];
  tag?: Box & { line: Line };
}

export interface PlacedEdge {
  from: string;
  to: string;
  dashed: boolean;
  d: string;
  label?: Box & { lines: Line[] };
}

export interface PlacedZone extends Box {
  kind: Zone['kind'];
  badge?: { x: number; y: number; text: string };
  lines: Line[];
}

export type LegendItem = { x: number; y: number; line: Line } & (
  | { swatch: 'flow'; dashed: boolean }
  | { swatch: 'onprem' | 'cloud' | 'saas' | 'controls' | 'optional' }
);

export interface Layout {
  width: number;
  height: number;
  zones: PlacedZone[];
  edges: PlacedEdge[];
  nodes: PlacedNode[];
  controls: Box & { title: Line; chips: (Box & { id: string; lines: Line[] })[] };
  legend: Box & { items: LegendItem[] };
}

const NODE_WIDTH = 236;
const NODE_MIN_HEIGHT = 54;
/** Room around a node's words: to the left (past its color bar), right, above, and below. */
const INSET = 18;
const PAD_RIGHT = 12;
const PAD_Y = 11;
const TITLE = { size: 14, line: 18 };
const SUB = { size: 12, line: 16 };
const SUB_GAP = 3;
const LABEL = { line: 13.5, size: 11, padX: 7, padY: 4 };

/** Breaks words into lines no wider than "max", then evens the lines out. */
function wrap(text: string, kind: TextKind, max: number, measure: Measure): string[] {
  const words = text.split(/\s+/);
  const greedy = (limit: number) => {
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (current && measure(next, kind) > limit) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  };
  const lines = greedy(max);
  if (lines.length < 2) return lines;
  let low = 0;
  let high = max;
  for (let round = 0; round < 12; round++) {
    const middle = (low + high) / 2;
    if (greedy(middle).length <= lines.length) high = middle;
    else low = middle;
  }
  return greedy(high);
}

function placeNode(id: string, node: Node, measure: Measure): PlacedNode {
  const max = NODE_WIDTH - INSET - PAD_RIGHT;
  const title = node.title.flatMap((words) => wrap(words, 'node-title', max, measure));
  const sub = (node.sub ?? []).flatMap((words) => wrap(words, 'node-sub', max, measure));
  const content = title.length * TITLE.line + (sub.length ? SUB_GAP + sub.length * SUB.line : 0);
  const h = Math.max(NODE_MIN_HEIGHT, content + 2 * PAD_Y);
  const x = node.x - NODE_WIDTH / 2;
  const y = node.y - h / 2;

  let top = node.y - content / 2;
  const lines: Line[] = [];
  const add = (words: string, kind: TextKind, { size, line }: typeof TITLE) => {
    lines.push({ x: x + INSET, y: top + line / 2 + size * 0.35, text: words, kind });
    top += line;
  };
  for (const words of title) add(words, 'node-title', TITLE);
  if (sub.length) top += SUB_GAP;
  for (const words of sub) add(words, 'node-sub', SUB);

  const placed: PlacedNode = {
    id,
    cls: node.cls,
    optional: node.optional ?? false,
    x,
    y,
    w: NODE_WIDTH,
    h,
    lines,
  };
  if (node.optional) {
    const w = measure('OPTIONAL', 'tag-text') + 16;
    placed.tag = {
      x: x + NODE_WIDTH - w - 12,
      y: y - 8,
      w,
      h: 16,
      line: { x: x + NODE_WIDTH - 12 - w / 2, y: y + 3.4, text: 'OPTIONAL', kind: 'tag-text' },
    };
  }
  return placed;
}

type Point = [number, number];

/** The node that an end names, the side, and the point there. */
function anchor(spec: string, nodes: Map<string, PlacedNode>) {
  const [id = '', side = '', offset = '0'] = spec.split(':');
  const node = nodes.get(id);
  if (!node) throw new Error(`A connection names a part that is not there: ${spec}`);
  const along = Number(offset);
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  const point: Point =
    side === 't'
      ? [cx + along, node.y]
      : side === 'b'
        ? [cx + along, node.y + node.h]
        : side === 'l'
          ? [node.x, cy + along]
          : [node.x + node.w, cy + along];
  return { id, side, point };
}

/** The corners of a connection, which only goes across and up and down. */
function route(edge: Edge, nodes: Map<string, PlacedNode>) {
  const from = anchor(edge.from, nodes);
  const to = anchor(edge.to, nodes);
  let [x, y] = from.point;
  const points: Point[] = [from.point];
  for (const step of edge.via ?? []) {
    const value = Number(step.slice(1));
    if (step.startsWith('x')) x = value;
    else y = value;
    points.push([x, y]);
  }
  const [endX, endY] = to.point;
  if (to.side === 'l' || to.side === 'r') {
    if (y !== endY) points.push([x, endY]);
  } else if (x !== endX) {
    points.push([endX, y]);
  }
  points.push(to.point);

  // Without repeated points, or points in the middle of a straight run.
  const corners: Point[] = [];
  for (const point of points) {
    const last = corners[corners.length - 1];
    if (last && last[0] === point[0] && last[1] === point[1]) continue;
    const before = corners[corners.length - 2];
    if (
      last &&
      before &&
      ((before[0] === last[0] && last[0] === point[0]) ||
        (before[1] === last[1] && last[1] === point[1]))
    ) {
      corners.pop();
    }
    corners.push(point);
  }
  return { from: from.id, to: to.id, corners };
}

/** An SVG path through the corners, each rounded. */
function path(points: Point[], radius = 10): string {
  const [first, ...rest] = points;
  let d = `M${first![0]},${first![1]}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const [x2, y2] = points[i + 2]!;
    const into = Math.hypot(x1 - x0, y1 - y0);
    const out = Math.hypot(x2 - x1, y2 - y1);
    const r = Math.min(radius, into / 2, out / 2);
    d += ` L${x1 - ((x1 - x0) / into) * r},${y1 - ((y1 - y0) / into) * r}`;
    d += ` Q${x1},${y1} ${x1 + ((x2 - x1) / out) * r},${y1 + ((y2 - y1) / out) * r}`;
  }
  const end = points[points.length - 1]!;
  return `${d} L${end[0]},${end[1]}`;
}

/** The middle of the longest straight run. */
function middle(points: Point[]): Point {
  let best = points[0]!;
  let longest = -1;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (length > longest) {
      longest = length;
      best = [(ax + bx) / 2, (ay + by) / 2];
    }
  }
  return best;
}

function placeEdge(edge: Edge, nodes: Map<string, PlacedNode>, measure: Measure): PlacedEdge {
  const { from, to, corners } = route(edge, nodes);
  const placed: PlacedEdge = { from, to, dashed: edge.dashed ?? false, d: path(corners) };
  if (!edge.label) return placed;

  const [ax, ay] = edge.at ? [edge.at[0]!, edge.at[1]!] : middle(corners);
  const words = edge.label.split('\n');
  const w = Math.max(...words.map((line) => measure(line, 'edge-label'))) + LABEL.padX * 2;
  const h = words.length * LABEL.line + LABEL.padY * 2;
  const cx = edge.align === 'start' ? ax + w / 2 : edge.align === 'end' ? ax - w / 2 : ax;
  const top = ay - (words.length * LABEL.line) / 2;
  placed.label = {
    x: cx - w / 2,
    y: ay - h / 2,
    w,
    h,
    lines: words.map((text, i) => ({
      x: cx,
      y: top + LABEL.line * (i + 0.5) + LABEL.size * 0.35,
      text,
      kind: 'edge-label',
    })),
  };
  return placed;
}

function placeZone(zone: Zone, measure: Measure): PlacedZone {
  const { kind, x, y, w, h, title, num } = zone;
  const baseline = y + 23;
  let left = x + 16;
  let badge: PlacedZone['badge'];
  if (num !== undefined) {
    badge = { x: left + 10, y: baseline - 4.5, text: String(num) };
    left += 28;
  }
  const lines = wrap(title, 'zone-title', x + w - 16 - left, measure).map((text, i) => ({
    x: left,
    y: baseline + i * 16,
    text,
    kind: 'zone-title' as const,
  }));
  return { kind, x, y, w, h, ...(badge ? { badge } : {}), lines };
}

/** The bar of controls that apply to everything, with a chip for each. */
function placeControls(model: Model, measure: Measure): Layout['controls'] {
  const { x, y, w, h, title, items } = model.controls;
  const titleX = x + 44;
  const start = titleX + measure(title, 'controls-title') + 28;
  const gap = 14;
  const width = (x + w - 16 - start - gap * (items.length - 1)) / items.length;
  const chips = items.map((item, i) => {
    const left = start + i * (width + gap);
    const words = wrap(item.text, 'controls-text', width - 24, measure);
    const height = words.length * 16 + 18;
    const top = y + (h - height) / 2;
    return {
      id: item.id,
      x: left,
      y: top,
      w: width,
      h: height,
      lines: words.map((text, line) => ({
        x: left + width / 2,
        y: top + 17 + line * 16 + 4.4,
        text,
        kind: 'controls-text' as const,
      })),
    };
  });
  return {
    x,
    y,
    w,
    h,
    title: { x: titleX, y: y + h / 2 + 5, text: title, kind: 'controls-title' },
    chips,
  };
}

/** What the colors and line styles mean, for the kinds that this diagram uses. */
function placeLegend(model: Model, measure: Measure): Layout['legend'] {
  const { x, y, w, h, labels = {} } = model.legend;
  const nodes = Object.values(model.nodes);
  const has = (cls: Node['cls']) => nodes.some((node) => node.cls === cls);

  type Entry = { text: string } & (
    | { swatch: 'flow'; dashed: boolean }
    | { swatch: 'onprem' | 'cloud' | 'saas' | 'controls' | 'optional' }
  );
  const kinds: Entry[] = [];
  if (has('onprem')) kinds.push({ swatch: 'onprem', text: labels.onprem ?? 'People' });
  if (has('cloud')) kinds.push({ swatch: 'cloud', text: labels.aws ?? 'AWS service' });
  if (has('saas')) kinds.push({ swatch: 'saas', text: labels.saas ?? 'Outside service' });
  kinds.push({ swatch: 'controls', text: model.controls.title });
  const styles: Entry[] = [{ swatch: 'flow', dashed: false, text: 'Primary data flow' }];
  if (model.edges.some((edge) => edge.dashed)) {
    styles.push({ swatch: 'flow', dashed: true, text: 'Optional / metadata flow' });
  }
  if (nodes.some((node) => node.optional)) {
    styles.push({ swatch: 'optional', text: 'Optional component' });
  }

  const perColumn = Math.max(1, Math.floor((h - 8) / 18));
  const items: LegendItem[] = [];
  let left = x + 16;
  for (const group of [kinds, styles]) {
    for (let start = 0; start < group.length; start += perColumn) {
      let widest = 0;
      group.slice(start, start + perColumn).forEach((entry, i) => {
        const cy = y + 13 + i * 18;
        const { text, ...swatch } = entry;
        items.push({
          ...swatch,
          x: left,
          y: cy,
          line: { x: left + 36, y: cy + 4, text, kind: 'legend-text' },
        });
        widest = Math.max(widest, 36 + measure(text, 'legend-text'));
      });
      left += widest + 22;
    }
  }
  return { x, y, w, h, items };
}

export function layoutDiagram(model: Model, measure: Measure): Layout {
  const nodes = Object.entries(model.nodes).map(([id, node]) => placeNode(id, node, measure));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return {
    width: model.canvas.width,
    height: model.canvas.height,
    zones: model.zones.map((zone) => placeZone(zone, measure)),
    edges: model.edges.map((edge) => placeEdge(edge, byId, measure)),
    nodes,
    controls: placeControls(model, measure),
    legend: placeLegend(model, measure),
  };
}
