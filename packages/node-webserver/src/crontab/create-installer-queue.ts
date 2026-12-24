import { getDate } from '../utils';
import type { CrontabInstaller, CrontabSection, Logger } from '../types';

/** Runs the writes of an installer one after the other. What fails is logged as `failure`, the server runs on without it. After a removal nothing is installed. */
const createInstallerQueue = (apply: (sections: CrontabSection[]) => Promise<void>, logger: Pick<Logger, 'error'>, failure: string): CrontabInstaller => {
  let chain = Promise.resolve();
  let removed = false;

  const enqueue = (sections: CrontabSection[]) => {
    chain = chain.then(() => apply(sections)).catch((error) => logger.error(`[${getDate()}] ${failure}`, error));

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

export default createInstallerQueue;
