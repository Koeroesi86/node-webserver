import { parseSummaryRows } from './parse-summary-rows';

const table = [
  '## Comparison with the base ❌ regression',
  '',
  '| Metric | Base | Pull request | Change | |',
  '| --- | --- | --- | --- | --- |',
  '| Throughput (req/s) | 4000 (4000-4000) | 4000 (4000-4000) | +0.0% | ✅ |',
  '| CPU bound dropped requests | 0 | 82 | n/a | ❌ |',
  '| p95 of all requests (ms) | 9.7 | 9.8 | +1.3% | ➖ |',
  '',
  '### Regressions',
  '',
  '- CPU bound dropped requests: 82 against 0',
].join('\n');

describe('parseSummaryRows', () => {
  it('reads the rows with every verdict', () => {
    expect(parseSummaryRows(table)).toEqual([
      { metric: 'Throughput (req/s)', base: '4000 (4000-4000)', head: '4000 (4000-4000)', verdict: '✅' },
      { metric: 'CPU bound dropped requests', base: '0', head: '82', verdict: '❌' },
      { metric: 'p95 of all requests (ms)', base: '9.7', head: '9.8', verdict: '➖' },
    ]);
  });

  it('leaves out the header, the separator and the list of regressions', () => {
    expect(parseSummaryRows(table).map(({ metric }) => metric)).not.toContain('Metric');
    expect(parseSummaryRows(table)).toHaveLength(3);
  });

  it('finds nothing in a text without a table', () => {
    expect(parseSummaryRows('## Comparison with the base\n\n❌ no summaries')).toEqual([]);
  });

  it('leaves out a table of other columns', () => {
    expect(parseSummaryRows('| `http_req_failed` | `rate<0.01` | ❌ failed |')).toEqual([]);
  });

  it.each([
    ['without the pipe in front', '- a | b | c | d | ❌ |'],
    ['without the pipe at the end', '| a | b | c | d | ❌xy'],
    ['with more cells than the table has', '| a | b | c | d | ❌ | e |'],
  ])('leaves out a line %s', (_name, line) => {
    expect(parseSummaryRows(line)).toEqual([]);
  });
});
