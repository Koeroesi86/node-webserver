import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { readFile } from '../utils';

/** the comparison summaries of the attempts below the folder, at any depth: the folders of the downloaded `load-test-results-*` artifacts, one per run */
export const readAttemptSummaries = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => /^compare-summary-attempt-\d+\.md$/.test(basename(path)))
    .sort()
    .map((path) => readFile(join(folder, path)))
    .filter((content) => content !== undefined);
