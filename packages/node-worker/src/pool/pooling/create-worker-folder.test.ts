import { mkdtempSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { basename, dirname, join } from 'path';
import createWorkerFolder from './create-worker-folder';

describe('createWorkerFolder', () => {
  let base: string;

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), 'worker-folder-'));
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  it('makes a folder named after the server and the worker, with a tmp folder in it', () => {
    const { root, tmp } = createWorkerFolder({ prefix: 'node-x-', id: 'abc', base });

    expect(dirname(root)).toBe(base);
    expect(basename(root)).toBe(`node-x-${process.pid}-abc`);
    expect(tmp).toBe(join(root, 'tmp'));
    expect(statSync(tmp).isDirectory()).toBe(true);
  });

  it('is for its user only', () => {
    const { root, tmp } = createWorkerFolder({ prefix: 'node-x-', id: 'abc', base });

    // windows has no such modes
    if (process.platform === 'win32') return;
    expect([root, tmp].map((folder) => statSync(folder).mode & 0o777)).toEqual([0o700, 0o700]);
  });

  it('makes a different folder for every worker', () => {
    const first = createWorkerFolder({ prefix: 'node-x-', id: 'a', base });
    const second = createWorkerFolder({ prefix: 'node-x-', id: 'b', base });

    expect(first.root).not.toBe(second.root);
  });

  it('is made in the temporary folder of the system by default', () => {
    const { root } = createWorkerFolder({ prefix: 'node-x-', id: 'default' });

    expect(dirname(root)).toBe(tmpdir());
    rmSync(root, { recursive: true, force: true });
  });
});
