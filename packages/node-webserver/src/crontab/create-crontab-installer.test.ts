import createCrontabInstaller from './create-crontab-installer';

describe('createCrontabInstaller', () => {
  const sections = [{ server: 'a.localhost (http)', lines: ['@daily true'] }];
  const logger = { error: jest.fn(), system: jest.fn() };
  let crontab: string;
  const read = jest.fn<Promise<string>, []>();
  const write = jest.fn(async (content: string) => {
    crontab = content;
  });
  const create = (platform: NodeJS.Platform = 'linux') => createCrontabInstaller({ id: 'id', logger, platform, read, write });

  beforeEach(() => {
    jest.clearAllMocks();
    crontab = '@daily mine\n';
    read.mockImplementation(async () => crontab);
  });

  it('writes the block once, and again only when it differs', async () => {
    const installer = create();

    await installer.install(sections);
    await installer.install(sections);

    expect(write).toHaveBeenCalledTimes(1);
    expect(crontab).toContain('@daily mine\n# BEGIN node-webserver id\n');
  });

  it('takes the block out for good on removal', async () => {
    const installer = create();
    await installer.install(sections);

    await installer.remove();
    await installer.install(sections);

    expect(crontab).toBe('@daily mine\n');
  });

  it('writes nothing over a crontab it cannot read, and says so when there are entries', async () => {
    read.mockRejectedValue(new Error('not allowed'));
    const installer = create();

    await installer.install([]);
    expect(logger.error).not.toHaveBeenCalled();
    await installer.install(sections);

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('was not updated'), expect.any(Error));
    expect(write).not.toHaveBeenCalled();
  });

  it('does nothing on Windows', async () => {
    await create('win32').install(sections);

    expect(read).not.toHaveBeenCalled();
  });
});
