import createInstallerQueue from './create-installer-queue';

describe('createInstallerQueue', () => {
  const logger = { error: jest.fn() };
  const sections = [{ server: 'a', lines: ['@daily true'] }];

  beforeEach(() => jest.clearAllMocks());

  it('applies one after the other, and says what failed without stopping', async () => {
    const order: string[] = [];
    const apply = jest.fn(async ([{ server }]: typeof sections) => {
      order.push(`start ${server}`);
      await Promise.resolve();
      order.push(`end ${server}`);
      if (server === 'b') throw new Error('no');
    });
    const queue = createInstallerQueue(apply, logger, 'It failed:');

    await Promise.all([queue.install(sections), queue.install([{ server: 'b', lines: [] }]), queue.install([{ server: 'c', lines: [] }])]);

    expect(order).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('It failed:'), expect.any(Error));
  });

  it('installs nothing after the removal, which applies what is kept', async () => {
    const apply = jest.fn(async () => undefined);
    const queue = createInstallerQueue(apply, logger, 'It failed:');
    const keep = [{ server: 'k', lines: ['@daily keep'], keep: true }];

    await queue.remove(keep);
    await queue.install(sections);

    expect(apply.mock.calls).toEqual([[keep]]);
  });
});
