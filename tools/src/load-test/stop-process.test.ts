import childProcess from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startProcess } from './start-process';
import { stopProcess } from './stop-process';

// Windows has no signals, a process that ignores the first one cannot exist there, see the test of its own below
const itPosix = process.platform === 'win32' ? it.skip : it;
const itWindows = process.platform === 'win32' ? it : it.skip;

describe('stopProcess', () => {
  const folder = mkdtempSync(join(tmpdir(), 'stop-process-'));

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it('stops a process that runs, and returns when it is gone', async () => {
    const running = startProcess([process.execPath, '-e', 'setInterval(() => undefined, 1000)'], join(folder, 'a.log'));

    await stopProcess(running);

    expect(running.process.exitCode !== null || running.process.signalCode !== null).toBe(true);
  });

  itPosix('kills a process that does not leave when it is asked to, after the time it was given', async () => {
    const logPath = join(folder, 'stubborn.log');
    const running = startProcess(
      [process.execPath, '-e', "process.on('SIGTERM', () => undefined); console.log('ready'); setInterval(() => undefined, 1000)"],
      logPath
    );
    // the process has to ignore the signal, so it is only asked once it said that it does
    while (!readFileSync(logPath, 'utf8').includes('ready')) await new Promise((done) => setTimeout(done, 20));

    await stopProcess(running, 200);

    expect(running.process.signalCode).toBe('SIGKILL');
  });

  itWindows('ends the processes that the process started as well', async () => {
    const logPath = join(folder, 'tree.log');
    const running = startProcess(
      [
        process.execPath,
        '-e',
        "const child = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'], { stdio: 'ignore' }); console.log('child ' + child.pid); setInterval(() => undefined, 1000)",
      ],
      logPath
    );
    while (!/child \d+/.test(readFileSync(logPath, 'utf8'))) await new Promise((done) => setTimeout(done, 20));
    const childPid = Number(/child (\d+)/.exec(readFileSync(logPath, 'utf8'))?.[1]);

    await stopProcess(running);
    await new Promise((done) => setTimeout(done, 500));

    expect(() => process.kill(childPid, 0)).toThrow();
  });

  it('does nothing for a process that has exited', async () => {
    const running = startProcess([process.execPath, '-e', ''], join(folder, 'b.log'));
    await running.exited;

    await expect(stopProcess(running)).resolves.toBeUndefined();
  });

  describe.each([
    ['exited by itself', { exitCode: 0, signalCode: null }],
    ['ended by a signal', { exitCode: null, signalCode: 'SIGKILL' }],
  ])('a process that is %s', (_name, ended) => {
    it('is not signalled again', async () => {
      const kill = jest.fn();

      await stopProcess({ process: { ...ended, pid: 4321, kill }, exited: Promise.resolve() } as never);

      expect(kill).not.toHaveBeenCalled();
    });
  });

  describe('on Windows, as far as taskkill is concerned', () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform');
    const fake = (pid: number | undefined) => ({ process: { exitCode: null, signalCode: null, pid, kill: jest.fn() }, exited: Promise.resolve() });

    beforeEach(() => Object.defineProperty(process, 'platform', { value: 'win32' }));
    afterEach(() => {
      if (platform) Object.defineProperty(process, 'platform', platform);
      jest.restoreAllMocks();
    });

    it('ends the process with all it started through taskkill, as kill() would leave them behind', async () => {
      const taskkill = jest.spyOn(childProcess, 'spawnSync').mockReturnValue({} as never);
      const running = fake(4321);

      await stopProcess(running as never);

      expect(taskkill).toHaveBeenCalledWith('taskkill', ['/pid', '4321', '/T', '/F'], { stdio: 'ignore' });
      expect(running.process.kill).not.toHaveBeenCalled();
    });

    it('does not call taskkill for a process that has no pid', async () => {
      const taskkill = jest.spyOn(childProcess, 'spawnSync').mockReturnValue({} as never);

      await stopProcess(fake(undefined) as never);

      expect(taskkill).not.toHaveBeenCalled();
    });
  });
});
