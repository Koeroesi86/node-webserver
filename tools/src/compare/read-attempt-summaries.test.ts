import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as fs from 'node:fs';
import { readAttemptSummaries } from './read-attempt-summaries';

jest.mock('node:fs', () => {
  const actual = jest.requireActual('node:fs');

  return { ...actual, readdirSync: jest.fn(actual.readdirSync) };
});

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

  it('puts the summaries in the order of their paths whatever order the folder lists them in', () => {
    write('run-1/compare-summary-attempt-1.md', 'first');
    write('run-2/compare-summary-attempt-1.md', 'second');
    jest.mocked(fs.readdirSync).mockReturnValueOnce(['run-2/compare-summary-attempt-1.md', 'run-1/compare-summary-attempt-1.md'] as never);

    expect(readAttemptSummaries(folder)).toEqual(['first', 'second']);
  });

  it('leaves out a summary that cannot be read', () => {
    write('run-1/compare-summary-attempt-1.md', 'attempt');
    mkdirSync(join(folder, 'run-2', 'compare-summary-attempt-1.md'), { recursive: true });

    // toEqual would not tell an undefined that is left from the end of the list
    expect(readAttemptSummaries(folder)).toStrictEqual(['attempt']);
  });
});
