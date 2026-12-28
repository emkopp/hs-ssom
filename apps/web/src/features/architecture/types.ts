// The shapes of the diagram models and the pattern lists under docs/architecture/
// (docs/specs/016-fast-tracks/data-model.md "Diagrams"). Only the parts that the site shows.

export interface Zone {
  kind: 'onprem' | 'saas' | 'boundary' | 'group';
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  num?: number;
}

export interface Node {
  /** The middle of the card. */
  x: number;
  y: number;
  cls: 'onprem' | 'cloud' | 'saas';
  title: string[];
  sub?: string[];
  optional?: boolean;
  short: string;
}

/** A connection. Its ends are "NODE:side" or "NODE:side:offset", with side t, r, b, or l. */
export interface Edge {
  from: string;
  to: string;
  /** Turns on the way: "x800" goes sideways to x=800, "y540" up or down to y=540. */
  via?: string[];
  label?: string;
  /** Where the label's middle goes, or its side when "align" says so. */
  at?: number[];
  align?: 'start' | 'end';
  dashed?: boolean;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Model {
  title: string;
  /** What the diagram shows, in words. */
  description: string;
  canvas: { width: number; height: number };
  zones: Zone[];
  nodes: Record<string, Node>;
  edges: Edge[];
  controls: Box & { title: string; items: { id: string; short: string; text: string }[] };
  legend: Box & { labels?: Record<string, string> };
  lens: { catalogs: string[]; default: string };
  assessments: Record<string, Record<string, Assessment>>;
}

export type Status = 'implemented' | 'implied' | 'opportunity' | 'na';

/** One place where a pattern shows: the part that gets the number, and what goes with it. */
export interface Site {
  mark: string;
  nodes?: string[];
  /** Connections, as "FROM>TO". */
  edges?: string[];
  text: string;
}

export interface Assessment {
  status: Status;
  sites?: Site[];
  check?: string;
  note?: string;
  /** For a grade taken from equivalent patterns: which ones. */
  derivedFrom?: string;
}

export interface PatternList {
  id: string;
  name: string;
  shortName: string;
  publisher: string;
  url: string;
  patterns: {
    id: string;
    name: string;
    summary: string;
    url: string;
    equivalents?: { list: string; id: string }[];
  }[];
}

export interface GradedPattern {
  id: string;
  name: string;
  summary: string;
  url: string;
  assessment: Assessment;
}

export interface GradedList {
  id: string;
  name: string;
  shortName: string;
  publisher: string;
  url: string;
  patterns: GradedPattern[];
}
