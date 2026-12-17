import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readAttemptSummaries } from './read-attempt-summaries';

describe('readAttemptSummaries', () => {
  let folder = '';

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'attempts-'));
  });

  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  const write = (path: string, content: string) => {
    mkdirSync(join(folder, path, '..'), { recursive: true });
    writeFileSync(join(folder, path), content);
  };

  it('reads the summaries of the attempts at any depth, in the order of their paths', () => {
    write('run-2/load-test-results-ubuntu/compare-summary-attempt-1.md', 'second run');
    write('run-1/load-test-results-ubuntu/compare-summary-attempt-1.md', 'first run, attempt 1');
    write('run-1/load-test-results-ubuntu/compare-summary-attempt-2.md', 'first run, attempt 2');

    expect(readAttemptSummaries(folder)).toEqual(['first run, attempt 1', 'first run, attempt 2', 'second run']);
  });

  it('leaves out the other files, also the summary of the access logs', () => {
    write('run-1/compare-summary-access-logs.md', 'access logs');
    write('run-1/compare-summary.md', 'old name');
    write('run-1/compare-summary-attempt-1.md', 'attempt');

    expect(readAttemptSummaries(folder)).toEqual(['attempt']);
  });

  it('finds nothing in an empty folder', () => {
    expect(readAttemptSummaries(folder)).toEqual([]);
  });
});
