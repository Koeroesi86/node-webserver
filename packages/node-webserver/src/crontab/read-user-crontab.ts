import runCrontab from './run-crontab';

/** the crontab of the user, empty when there is none. Rejects when it cannot be told, so that nothing is written over it. */
const readUserCrontab = (user?: string): Promise<string> =>
  runCrontab(['-l'], { user }).catch((error) => {
    if (error instanceof Error && /no crontab for/i.test(error.message)) return '';
    throw error;
  });

export default readUserCrontab;
