import createTaskInstaller from './create-task-installer';

describe('createTaskInstaller', () => {
  const sections = [{ server: 'a.localhost (http)', lines: ['# nightly', '@daily backup.cmd', '*/5 * * * * ping.cmd'] }];
  const logger = { error: jest.fn(), system: jest.fn() };
  let tasks: string[];
  const run = jest.fn(async (args: string[]) => {
    if (args[0] === '/create') tasks.push(args[3]);
    if (args[0] === '/delete') tasks = tasks.filter((name) => name !== args[3]);

    return ['"TaskName","Next Run Time","Status"', ...tasks.map((name) => `"${name}","N/A","Ready"`), '"\\Other","N/A","Ready"'].join('\r\n');
  });
  const create = () => createTaskInstaller({ id: 'id', logger, run });
  const creates = () => run.mock.calls.filter(([args]) => args[0] === '/create').map(([args]) => args);

  beforeEach(() => {
    jest.clearAllMocks();
    tasks = [];
  });

  it('creates a task per job in the folder of the configuration, and again only when they differ', async () => {
    const installer = create();

    await installer.install(sections);
    await installer.install(sections);

    expect(creates()).toEqual([
      expect.arrayContaining([expect.stringMatching(/^\\node-webserver\\[0-9a-f]{12}\\job-1$/), '/sc', 'daily', '/tr', 'cmd /c backup.cmd']),
      expect.arrayContaining(['/sc', 'minute', '/mo', '5', '/tr', 'cmd /c ping.cmd']),
    ]);
  });

  it('replaces the tasks it made, and leaves the others', async () => {
    const installer = create();
    await installer.install(sections);

    await installer.install([{ server: 'a.localhost (http)', lines: ['@hourly other.cmd'] }]);

    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatch(/job-1$/);
    expect(run).not.toHaveBeenCalledWith(['/delete', '/f', '/tn', '\\Other']);
  });

  it('deletes the tasks on removal for good, but the ones it is told to keep', async () => {
    const installer = create();
    await installer.install(sections);

    await installer.remove([{ server: 'b.localhost (http)', lines: ['@daily keep.cmd'], keep: true }]);
    await installer.install(sections);

    expect(tasks).toHaveLength(1);
    expect(creates().at(-1)).toContain('cmd /c keep.cmd');
  });

  it('says so when the Task Scheduler refuses, and tries again with the next change', async () => {
    run.mockRejectedValueOnce(new Error('access denied'));
    const installer = create();

    await installer.install(sections);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('were not updated'), expect.any(Error));
    await installer.install(sections);

    expect(creates()).toHaveLength(2);
  });
});
