import readUserCrontab from './read-user-crontab';
import runCrontab from './run-crontab';

jest.mock('./run-crontab', () => ({ __esModule: true, default: jest.fn() }));

describe('readUserCrontab', () => {
  it('lists the crontab of the user', async () => {
    jest.mocked(runCrontab).mockResolvedValue('@daily true\n');

    await expect(readUserCrontab('web')).resolves.toBe('@daily true\n');

    expect(runCrontab).toHaveBeenCalledWith(['-l'], { user: 'web' });
  });

  it('is empty for a user without one', async () => {
    jest.mocked(runCrontab).mockRejectedValue(new Error('crontab -l failed: no crontab for web'));

    await expect(readUserCrontab()).resolves.toBe('');
  });

  it('rejects when it cannot be told', async () => {
    jest.mocked(runCrontab).mockRejectedValue(new Error('not allowed'));

    await expect(readUserCrontab()).rejects.toThrow('not allowed');
  });
});
