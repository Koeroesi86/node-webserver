import { createHash } from 'crypto';
import createInstallerQueue from './create-installer-queue';
import runSchtasks from './run-schtasks';
import translateCronLine from './translate-cron-line';
import { getDate } from '../utils';
import type { CrontabInstaller, CrontabSection, Logger, ScheduledTask } from '../types';

interface InstallerOptions {
  /** what tells the tasks of this server from the ones of others: the folder of the tasks is named after it */
  id: string;
  logger: Pick<Logger, 'error' | 'system'>;
  run?: typeof runSchtasks;
}

/** one after the other, as the Task Scheduler is asked for one task at a time */
const inSequence = <T>(items: T[], each: (item: T, index: number) => Promise<unknown>) =>
  items.reduce((done, item, index) => done.then(() => each(item, index)), Promise.resolve<unknown>(undefined));

/**
 * The installer of a Windows machine: the jobs are tasks of the Task Scheduler in a folder of their own, replaced when they change and deleted on removal, as the block of a crontab is.
 * The tasks run as the user that created them. What fails is logged, the server runs on without it.
 */
const createTaskInstaller = ({ id, logger, run = runSchtasks }: InstallerOptions): CrontabInstaller => {
  const folder = `\\node-webserver\\${createHash('sha1').update(id).digest('hex').slice(0, 12)}`;
  let applied: string | undefined;

  const listTasks = async () =>
    (await run(['/query', '/fo', 'csv', '/nh']))
      .split(/\r?\n/)
      .flatMap((line) => /^"([^"]+)"/.exec(line)?.[1] ?? [])
      .filter((name) => name.startsWith(`${folder}\\`));

  const toTasks = (sections: CrontabSection[]): ScheduledTask[] =>
    sections
      .flatMap(({ lines }) => lines)
      .flatMap((line) => translateCronLine(line) ?? [])
      .flatMap((translation) => ('task' in translation ? [translation.task] : []));

  const apply = async (sections: CrontabSection[]) => {
    const tasks = toTasks(sections);
    const key = JSON.stringify(tasks);
    if (key === applied) return;

    // not known to be what is installed from here on, a failure in between is tried again
    applied = undefined;
    await inSequence(await listTasks(), (name) => run(['/delete', '/f', '/tn', name]));
    await inSequence(tasks, ({ schedule, command }, index) =>
      run(['/create', '/f', '/tn', `${folder}\\job-${index + 1}`, ...schedule, '/tr', `cmd /c ${command}`])
    );
    applied = key;
    logger.system(`[${getDate()}] The tasks of the Task Scheduler were updated`);
  };

  return createInstallerQueue(apply, logger, 'The tasks of the Task Scheduler were not updated:');
};

export default createTaskInstaller;
