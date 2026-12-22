import { existsSync, rmSync } from 'fs';
import { mkdir, mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import sweepWorkerFolders from './sweep-worker-folders';

jest.mock('fs', () => ({ ...jest.requireActual<typeof import('fs')>('fs'), rmSync: jest.fn(jest.requireActual<typeof import('fs')>('fs').rmSync) }));

/** a process id that no process has: the highest one linux allows is 4194304 */
const deadPid = 2 ** 22 + 1000;

describe('sweepWorkerFolders', () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'sweep-'));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('removes the folders of a server that is gone, and nothing else', async () => {
    const left = join(folder, `node-lambda-${deadPid}-abc123`);
    const running = join(folder, `node-lambda-${process.pid}-abc123`);
    const parent = join(folder, `node-lambda-${process.ppid}-abc123`);
    const other = join(folder, 'something-else');
    await Promise.all([left, running, parent, other].map((path) => mkdir(join(path, 'tmp'), { recursive: true })));

    sweepWorkerFolders('node-lambda-', folder);

    expect([left, running, parent, other].map((path) => existsSync(path))).toEqual([false, true, true, true]);
  });

  it('skips a folder that cannot be removed yet and still removes the others', async () => {
    const locked = join(folder, `node-lambda-${deadPid}-locked`);
    const left = join(folder, `node-lambda-${deadPid}-left`);
    await Promise.all([locked, left].map((path) => mkdir(join(path, 'tmp'), { recursive: true })));
    const actualRmSync = jest.requireActual<typeof import('fs')>('fs').rmSync;
    jest.mocked(rmSync).mockImplementation((path, options) => {
      if (String(path) === locked) throw Object.assign(new Error('EPERM, Permission denied'), { code: 'EPERM' });
      return actualRmSync(path, options);
    });

    expect(() => sweepWorkerFolders('node-lambda-', folder)).not.toThrow();

    expect([locked, left].map((path) => existsSync(path))).toEqual([true, false]);
  });
});
