import removeCrontab from './remove-crontab';
import createCrontabInstaller from './create-crontab-installer';

jest.mock('./create-crontab-installer', () => ({ __esModule: true, default: jest.fn() }));

describe('removeCrontab', () => {
  it('removes the block of the configuration file from the crontab of the user', async () => {
    const remove = jest.fn(async () => undefined);
    jest.mocked(createCrontabInstaller).mockReturnValue({ install: jest.fn(), remove });

    await removeCrontab('/srv/configuration.js', 'web');

    expect(createCrontabInstaller).toHaveBeenCalledWith(expect.objectContaining({ id: '/srv/configuration.js', user: 'web' }));
    expect(remove).toHaveBeenCalled();
  });
});
