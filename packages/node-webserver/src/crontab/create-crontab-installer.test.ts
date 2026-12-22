import createCrontabInstaller from './create-crontab-installer';
import createTaskInstaller from './create-task-installer';

jest.mock('./create-task-installer', () => ({ __esModule: true, default: jest.fn(() => ({ install: jest.fn(), remove: jest.fn() })) }));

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

  it('leaves the sections it is told to keep when the block is taken out', async () => {
    const installer = create();
    await installer.install(sections);

    await installer.remove([{ server: 'b.localhost (http)', lines: ['@daily backup'], keep: true }]);
    await installer.install(sections);

    expect(crontab).toContain('# b.localhost (http)\n@daily backup\n# END');
    expect(crontab).not.toContain('@daily true');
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

  it('builds the block again from a crontab that changed before the write', async () => {
    crontab = '@daily mine\n@daily edited\n';
    read.mockResolvedValueOnce('@daily mine\n').mockResolvedValueOnce('@daily mine\n@daily edited\n');

    await create().install(sections);

    expect(write).toHaveBeenCalledTimes(1);
    expect(crontab).toContain('@daily edited\n# BEGIN node-webserver id\n');
  });

  it('gives up and says so when the crontab keeps changing', async () => {
    let count = 0;
    read.mockImplementation(async () => `@daily ${count++}\n`);

    await create().install(sections);

    expect(write).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('was not updated'), expect.any(Error));
  });

  it('hands the jobs to the Task Scheduler on Windows, and leaves the crontab alone', async () => {
    await create('win32').install(sections);

    expect(read).not.toHaveBeenCalled();
    expect(createTaskInstaller).toHaveBeenCalledWith(expect.objectContaining({ id: 'id' }));
  });
});
