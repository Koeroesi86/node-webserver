import writeUserCrontab from './write-user-crontab';
import runCrontab from './run-crontab';

jest.mock('./run-crontab', () => ({ __esModule: true, default: jest.fn(async () => '') }));

describe('writeUserCrontab', () => {
  it('hands the content to crontab', async () => {
    await writeUserCrontab('@daily true\n', 'web');

    expect(runCrontab).toHaveBeenCalledWith(['-'], { input: '@daily true\n', user: 'web' });
  });
});
