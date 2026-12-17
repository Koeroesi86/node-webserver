import { countFailedMetrics } from './count-failed-metrics';

const summary = (...rows: [string, string, string, string][]) =>
  [
    '| Metric | Base | Pull request | Change | |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(([metric, base, head, verdict]) => `| ${metric} | ${base} | ${head} | n/a | ${verdict} |`),
  ].join('\n');

const cpu = (head: string, verdict: string): [string, string, string, string] => ['CPU bound dropped requests', '0', head, verdict];
const throughput = (verdict: string): [string, string, string, string] => ['Throughput (req/s)', '4000', '3000', verdict];

describe('countFailedMetrics', () => {
  it('counts no failure when every row passed', () => {
    expect(countFailedMetrics([summary(cpu('0', '✅'), throughput('✅'))])).toEqual({ attempts: 1, failedAttempts: 0, metrics: [] });
  });

  it('counts the attempts, also the ones without a table', () => {
    expect(countFailedMetrics(['', summary(cpu('82', '❌'))])).toMatchObject({ attempts: 2, failedAttempts: 1 });
  });

  it('counts how often a metric failed and what was measured then', () => {
    const { metrics } = countFailedMetrics([summary(cpu('82', '❌')), summary(cpu('0', '✅')), summary(cpu('40', '❌'))]);

    expect(metrics).toEqual([{ metric: 'CPU bound dropped requests', failed: 2, alone: 2, values: ['0 → 82', '0 → 40'] }]);
  });

  it('counts a metric as alone only in the attempts where no other row failed', () => {
    const { metrics } = countFailedMetrics([summary(cpu('82', '❌'), throughput('❌')), summary(cpu('82', '❌'), throughput('✅'))]);

    expect(metrics.find(({ metric }) => metric === 'CPU bound dropped requests')).toMatchObject({ failed: 2, alone: 1 });
    expect(metrics.find(({ metric }) => metric === 'Throughput (req/s)')).toMatchObject({ failed: 1, alone: 0 });
  });

  it('lists the metric that failed most often first', () => {
    const { metrics } = countFailedMetrics([summary(throughput('❌')), summary(cpu('82', '❌'), throughput('❌'))]);

    expect(metrics.map(({ metric }) => metric)).toEqual(['Throughput (req/s)', 'CPU bound dropped requests']);
  });
});
