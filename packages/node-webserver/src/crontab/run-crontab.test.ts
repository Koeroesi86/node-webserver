import { execFile } from 'child_process';
import runCrontab from './run-crontab';

jest.mock('child_process', () => ({ execFile: jest.fn() }));

type Callback = (error: (Error & { code?: string }) | null, stdout: string, stderr: string) => void;

describe('runCrontab', () => {
  const stdin = { on: jest.fn(), end: jest.fn() };
  const answer = (error: Parameters<Callback>[0], stdout = '', stderr = '') =>
    jest.mocked(execFile).mockImplementation((...args: unknown[]) => {
      const callback = args[3];
      if (typeof callback === 'function') queueMicrotask(() => callback(error, stdout, stderr));

      return { stdin } as never;
    });

  beforeEach(() => jest.clearAllMocks());

  it('gives the command its input and resolves with its output', async () => {
    answer(null, 'out');

    await expect(runCrontab(['-'], { input: 'in', user: 'web' })).resolves.toBe('out');

    expect(execFile).toHaveBeenCalledWith('crontab', ['-u', 'web', '-'], expect.anything(), expect.any(Function));
    expect(stdin.end).toHaveBeenCalledWith('in');
  });

  it('rejects with what the command said and the code of the error', async () => {
    answer(Object.assign(new Error('spawn crontab ENOENT'), { code: 'ENOENT' }));

    await expect(runCrontab(['-l'])).rejects.toMatchObject({ message: 'crontab -l failed: spawn crontab ENOENT', code: 'ENOENT' });
  });
});
