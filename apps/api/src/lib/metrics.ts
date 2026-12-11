// Custom metrics using CloudWatch "embedded metric format" (EMF): a specially shaped log
// line that CloudWatch turns into a metric, with no extra API calls.
//
// Lines go straight to stdout. console.log would add a prefix in Lambda's text log format,
// and Lambda's JSON log format also needs care with hand-written EMF, so the functions
// must keep the text log format.
//
// Every metric has an Environment dimension, so dev and prod never share a metric. The
// alarms must name the same dimensions.

export type NoteOperation = 'add' | 'list' | 'delete';
export type ProbeCheck = 'landing' | 'auth-pages';

export const METRIC_NAMESPACE = 'HsSsom';

export interface Metrics {
  noteOperationFailure(operation: NoteOperation): void;
  /** Report every probe run: 1 for failure, 0 for success. */
  probeResult(check: ProbeCheck, failed: boolean): void;
  /** A server failure in the people or admin routes. */
  peopleOperationFailure(): void;
  /** Report every finish run of the analytics job: 1 if a day's copy is missing, else 0. */
  analyticsCopyResult(failed: boolean): void;
}

export interface MetricsOptions {
  environment: string;
  write?: (line: string) => void;
  now?: () => number;
}

export function createMetrics(options: MetricsOptions): Metrics {
  const write = options.write ?? ((line: string) => void process.stdout.write(line));
  const now = options.now ?? Date.now;

  function emit(name: string, value: number, dimensions: Record<string, string> = {}): void {
    const all = { Environment: options.environment, ...dimensions };
    const line = {
      _aws: {
        Timestamp: now(),
        CloudWatchMetrics: [
          {
            Namespace: METRIC_NAMESPACE,
            Dimensions: [Object.keys(all)],
            Metrics: [{ Name: name, Unit: 'Count' }],
          },
        ],
      },
      ...all,
      [name]: value,
    };
    write(`${JSON.stringify(line)}\n`);
  }

  return {
    noteOperationFailure: (operation) => emit('NoteOperationFailure', 1, { Operation: operation }),
    probeResult: (check, failed) => emit('ProbeFailure', failed ? 1 : 0, { Check: check }),
    peopleOperationFailure: () => emit('PeopleOperationFailure', 1),
    analyticsCopyResult: (failed) => emit('AnalyticsCopyFailure', failed ? 1 : 0),
  };
}
