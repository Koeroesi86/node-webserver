import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

describe('count-failed-attempts script', () => {
  let folder = '';

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'count-failed-'));
  });

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  const run = (args: string[]) => spawnSync('node', [resolve(__dirname, '../../dist/scripts/count-failed-attempts.js'), ...args], { encoding: 'utf8' });

  it('prints how often a row failed over the attempts of the folder', () => {
    const table = (head: string, verdict: string) =>
      `| Metric | Base | Pull request | Change | |\n| --- | --- | --- | --- | --- |\n| CPU bound dropped requests | 0 | ${head} | n/a | ${verdict} |`;
    writeFileSync(join(folder, 'compare-summary-attempt-1.md'), table('82', '❌'));
    writeFileSync(join(folder, 'compare-summary-attempt-2.md'), table('0', '✅'));

    const { status, stdout } = run([folder]);

    expect(status).toBe(0);
    expect(stdout).toContain('1 of 2 attempts failed');
    expect(stdout).toContain('| CPU bound dropped requests | 1 | 1 | 0 → 82 |');
  });

  it('exits with 1 and the usage without a folder', () => {
    const { status, stderr } = run([]);

    expect(status).toBe(1);
    expect(stderr).toContain('Usage: node count-failed-attempts.js');
  });
});
