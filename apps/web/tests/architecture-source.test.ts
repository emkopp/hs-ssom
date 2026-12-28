// The site and the repository's documents show the same diagrams and patterns
// (docs/specs/016-fast-tracks FR-018, research R3), and nothing private is in them (FR-020).
import { describe, expect, it } from 'vitest';
import { DIAGRAMS } from '../src/features/architecture/sources.ts';

const files = import.meta.glob<string>(['../../../docs/architecture/**/*.{html,json,md,svg}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const file = (end: string) => {
  const found = Object.entries(files).find(([path]) => path.endsWith(end));
  if (!found) throw new Error(`${end} was not found.`);
  return found[1];
};

interface Embedded {
  catalogs: {
    id: string;
    name: string;
    shortName: string;
    publisher: string;
    url: string;
    items: { id: string; name: string; summary: string; url: string; assessment: unknown }[];
  }[];
  defaultCatalog: string;
}

/** What a generated page holds, from one of its two data blocks. */
function embedded(page: string, id: string): unknown {
  const found = new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`).exec(
    page,
  );
  if (!found?.[1]) throw new Error(`The page holds no ${id}.`);
  return JSON.parse(found[1]);
}

describe('the diagrams', () => {
  it('are the whole site, and the analytics copies', () => {
    expect(DIAGRAMS.map((one) => [one.id, one.label])).toEqual([
      ['site', 'Whole site'],
      ['analytics', 'ETL and analytics'],
    ]);
  });
});

describe.each([
  ['site', 'hs-ssom-system-design.html'],
  ['analytics', 'hs-ssom-analytics.html'],
])('the document page of the %s view', (id, page) => {
  const diagram = DIAGRAMS.find((one) => one.id === id)!;

  it('holds the same model as the site draws', () => {
    const model: Record<string, unknown> = { ...diagram.model };
    delete model.assessments;
    delete model.lens;
    expect(embedded(file(page), 'model-data')).toEqual(model);
  });

  it('holds the same patterns, grades, and places as the site shows', () => {
    const lens = embedded(file(page), 'lens-data') as Embedded;
    expect(diagram.lists.map((list) => list.id)).toEqual(lens.catalogs.map((one) => one.id));
    expect(diagram.defaultList).toBe(lens.defaultCatalog);
    expect(diagram.lists).toEqual(
      lens.catalogs.map(({ id, name, shortName, publisher, url, items }) => ({
        id,
        name,
        shortName,
        publisher,
        url,
        patterns: items.map((item) => ({
          id: item.id,
          name: item.name,
          summary: item.summary,
          url: item.url,
          assessment: item.assessment,
        })),
      })),
    );
  });
});

describe('nothing private', () => {
  const read = Object.keys(files);

  it('looks at the models, the patterns, the guide, and the drawing', () => {
    expect(read.filter((path) => path.endsWith('.model.json'))).toHaveLength(2);
    for (const end of ['patterns.json', 'README.md', 'system-design.svg']) {
      expect(read.some((path) => path.endsWith(end))).toBe(true);
    }
  });

  it.each([
    ['an account number', /(?<![\d.])\d{12}(?![\d.])/],
    ['a resource name', /arn:aws/i],
    ['an email address', /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
    ['an assigned address', /[a-z0-9]{13}\.cloudfront\.net|\.execute-api\.|amazoncognito\.com/i],
    ['a user pool', /us-east-2_[A-Za-z0-9]{9}/],
  ])('has no %s', (_, pattern) => {
    expect(read.filter((path) => pattern.test(files[path] ?? ''))).toEqual([]);
  });
});
