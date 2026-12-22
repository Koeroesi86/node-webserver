import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import trackWorkerFolder from './track-worker-folder';

describe('trackWorkerFolder', () => {
  it('hooks the process exit only while a folder is tracked, once for all of them', () => {
    const before = process.listenerCount('exit');

    const untrackFirst = trackWorkerFolder('/worker-a');
    const untrackSecond = trackWorkerFolder('/worker-b');
    expect(process.listenerCount('exit')).toBe(before + 1);

    untrackFirst();
    expect(process.listenerCount('exit')).toBe(before + 1);
    untrackSecond();
    expect(process.listenerCount('exit')).toBe(before);
  });

  it('removes the folders that are still tracked when the process exits, and not those that were released', () => {
    const [kept, released] = [fs.mkdtempSync(path.join(os.tmpdir(), 'worker-kept-')), fs.mkdtempSync(path.join(os.tmpdir(), 'worker-released-'))];
    const untrack = trackWorkerFolder(kept);
    trackWorkerFolder(released)();

    // the listener of the module only, as the test runner has its own
    process.listeners('exit').at(-1)?.call(process, 0);
    untrack();

    expect(fs.existsSync(kept)).toBe(false);
    expect(fs.existsSync(released)).toBe(true);
    fs.rmSync(released, { recursive: true, force: true });
  });
});
