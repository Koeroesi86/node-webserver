import type { AttemptCounts, FailedMetricCount } from '../types/attempt-counts';
import { parseSummaryRows } from './parse-summary-rows';

/** counts over the comparison summaries of the attempts of the load test which metrics failed, how often, and how often a metric was the only one to fail */
export const countFailedMetrics = (summaries: string[]): AttemptCounts => {
  const failures = summaries.map((summary) => parseSummaryRows(summary).filter(({ verdict }) => verdict === '❌'));
  const counts = new Map<string, FailedMetricCount>();
  failures.forEach((rows) =>
    rows.forEach(({ metric, base, head }) => {
      const count = counts.get(metric) ?? { metric, failed: 0, alone: 0, values: [] };
      counts.set(metric, {
        ...count,
        failed: count.failed + 1,
        alone: count.alone + (rows.length === 1 ? 1 : 0),
        values: [...count.values, `${base} → ${head}`],
      });
    })
  );

  return {
    attempts: summaries.length,
    failedAttempts: failures.filter((rows) => rows.length > 0).length,
    metrics: [...counts.values()].sort((a, b) => b.failed - a.failed || a.metric.localeCompare(b.metric)),
  };
};
