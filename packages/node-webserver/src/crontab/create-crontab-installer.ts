import createInstallerQueue from './create-installer-queue';
import createTaskInstaller from './create-task-installer';
import readUserCrontab from './read-user-crontab';
import replaceCrontabBlock from './replace-crontab-block';
import writeUserCrontab from './write-user-crontab';
import { CRONTAB_WRITE_TRIES } from '../constants';
import { getDate } from '../utils';
import type { CrontabInstaller, CrontabSection, Logger } from '../types';

interface InstallerOptions {
  /** what tells the block of this server from the ones of others in the same crontab */
  id: string;
  logger: Pick<Logger, 'error' | 'system'>;
  /** whose crontab it is, the one of the process by default */
  user?: string;
  platform?: NodeJS.Platform;
  read?: typeof readUserCrontab;
  write?: typeof writeUserCrontab;
}

/**
 * Keeps the block of a server in the crontab, one write after the other. What fails is logged, the server runs on without it.
 * Windows has no crontab: the jobs are tasks of the Task Scheduler there.
 */
const createCrontabInstaller = ({
  id,
  logger,
  user,
  platform = process.platform,
  read = readUserCrontab,
  write = writeUserCrontab,
}: InstallerOptions): CrontabInstaller => {
  if (platform === 'win32') return createTaskInstaller({ id, logger });

  const readCurrent = (sections: CrontabSection[]) =>
    read(user).catch((error) => {
      // without a section there is most likely nothing to take out, and a system without cron is no problem
      if (sections.length) throw error;
    });

  // `crontab -` cannot compare and swap: reading again right before the write narrows the window of a lost change, it does not close it
  const apply = async (sections: CrontabSection[], tries = CRONTAB_WRITE_TRIES): Promise<void> => {
    const current = await readCurrent(sections);
    if (current === undefined) return;

    const next = replaceCrontabBlock(current, id, sections);
    if (next === current) return;

    const unchanged = (await readCurrent(sections)) === current;
    if (!unchanged && tries <= 1) throw new Error(`the crontab changed ${CRONTAB_WRITE_TRIES} times while it was written`);
    if (!unchanged) return apply(sections, tries - 1);

    await write(next, user);
    logger.system(`[${getDate()}] The crontab was updated`);
  };

  return createInstallerQueue(apply, logger, 'The crontab was not updated:');
};

export default createCrontabInstaller;
