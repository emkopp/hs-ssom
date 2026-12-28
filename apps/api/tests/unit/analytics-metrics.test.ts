// The "analytics-copy" alarm reads AnalyticsCopyFailure with the Environment dimension only
// (docs/specs/009-daily-analytics-exports/data-model.md "Job metric").
import { describe, expect, it } from 'vitest';
import { createMetrics } from '../../src/lib/metrics.ts';

function linesFrom(report: (metrics: ReturnType<typeof createMetrics>) => void) {
  const lines: string[] = [];
  report(createMetrics({ environment: 'dev', write: (line) => lines.push(line), now: () => 1000 }));
  return lines.map((line) => JSON.parse(line) as Record<string, unknown>);
}

describe('analytics copy metric', () => {
  it.each([
    [true, 1],
    [false, 0],
  ])('reports failed=%s as %d, in one line', (failed, value) => {
    expect(linesFrom((metrics) => metrics.analyticsCopyResult(failed))).toEqual([
      {
        _aws: {
          Timestamp: 1000,
          CloudWatchMetrics: [
            {
              Namespace: 'HsSsom',
              Dimensions: [['Environment']],
              Metrics: [{ Name: 'AnalyticsCopyFailure', Unit: 'Count' }],
            },
          ],
        },
        Environment: 'dev',
        AnalyticsCopyFailure: value,
      },
    ]);
  });
});
