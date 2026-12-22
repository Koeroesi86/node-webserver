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

/** Keeps the block of a server in the crontab, one write after the other. What fails is logged, the server runs on without it. */
const createCrontabInstaller = ({
  id,
  logger,
  user,
  platform = process.platform,
  read = readUserCrontab,
  write = writeUserCrontab,
}: InstallerOptions): CrontabInstaller => {
  let chain = Promise.resolve();
  let removed = false;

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

  const enqueue = (sections: CrontabSection[]) => {
    // Windows has no crontab, a server that asks for one is refused by the check of the configuration
    if (platform === 'win32') return chain;

    chain = chain.then(() => apply(sections)).catch((error) => logger.error(`[${getDate()}] The crontab was not updated:`, error));

    return chain;
  };

  return {
    install: (sections) => (removed ? chain : enqueue(sections)),
    remove: (keep = []) => {
      removed = true;

      return enqueue(keep);
    },
  };
};

export default createCrontabInstaller;
