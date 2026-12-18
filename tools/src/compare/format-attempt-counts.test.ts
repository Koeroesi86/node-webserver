import { formatAttemptCounts } from './format-attempt-counts';

describe('formatAttemptCounts', () => {
  it('says that no attempt failed, without a table', () => {
    expect(formatAttemptCounts({ attempts: 4, failedAttempts: 0, metrics: [] })).toBe('0 of 4 attempts failed\n');
  });

  it('lists a row per metric with the values of the failed attempts', () => {
    const text = formatAttemptCounts({
      attempts: 4,
      failedAttempts: 2,
      metrics: [{ metric: 'CPU bound dropped requests', failed: 2, alone: 1, values: ['0 → 82', '0 → 40'] }],
    });

    expect(text).toContain('2 of 4 attempts failed');
    expect(text).toContain('| CPU bound dropped requests | 2 | 1 | 0 → 82, 0 → 40 |');
  });
});
