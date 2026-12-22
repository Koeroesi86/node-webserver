import { execFile } from 'child_process';
import runSchtasks from './run-schtasks';

jest.mock('child_process', () => ({ execFile: jest.fn() }));

describe('runSchtasks', () => {
  const answer = (error: Error | null, stdout = '', stderr = '') =>
    jest.mocked(execFile).mockImplementation((...args: unknown[]) => {
      const callback = args[3];
      if (typeof callback === 'function') queueMicrotask(() => callback(error, stdout, stderr));

      return {} as never;
    });

  it('resolves with what the command wrote', async () => {
    answer(null, 'out');

    await expect(runSchtasks(['/query'])).resolves.toBe('out');

    expect(execFile).toHaveBeenCalledWith('schtasks', ['/query'], expect.objectContaining({ windowsHide: true }), expect.any(Function));
  });

  it('rejects with what the command said', async () => {
    answer(new Error('exit 1'), '', 'access denied\n');

    await expect(runSchtasks(['/delete', '/tn', 'x'])).rejects.toThrow('schtasks /delete failed: access denied');
  });
});
