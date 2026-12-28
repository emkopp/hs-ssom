// The diagrams, patterns, and guide, straight from docs/architecture/, so that the site and the
// repository's documents cannot differ (docs/specs/016-fast-tracks FR-018, research R3). Only the
// Architecture page imports this, so none of it is fetched before the page is opened.
import guideText from '../../../../../docs/architecture/README.md?raw';
import { gradePatterns } from './patterns.ts';
import { readGuide } from './steps.ts';
import type { GradedList, Model, PatternList } from './types.ts';

// "glob" takes the files without bringing their folder into the type check.
const models = import.meta.glob<Model>(
  '../../../../../docs/architecture/cloud-reference-architecture/*.model.json',
  { import: 'default', eager: true },
);
const patternFiles = import.meta.glob<{ lists: PatternList[] }>(
  '../../../../../docs/architecture/cloud-reference-architecture/patterns.json',
  { import: 'default', eager: true },
);
const lists = Object.values(patternFiles)[0]?.lists ?? [];

export interface Diagram {
  id: 'site' | 'analytics';
  label: string;
  model: Model;
  lists: GradedList[];
  defaultList: string;
}

function diagram(id: Diagram['id'], label: string, file: string): Diagram {
  const model = Object.entries(models).find(([path]) => path.endsWith(`/${file}`))?.[1];
  if (!model) throw new Error(`The diagram model ${file} is missing.`);
  return {
    id,
    label,
    model,
    lists: gradePatterns(model, lists),
    defaultList: model.lens.default,
  };
}

export const DIAGRAMS: readonly Diagram[] = [
  diagram('site', 'Whole site', 'hs-ssom-system-design.model.json'),
  diagram('analytics', 'ETL and analytics', 'hs-ssom-analytics.model.json'),
];

export const GUIDE = readGuide(guideText);
