import runCrontab from './run-crontab';

/** replaces the crontab of the user */
const writeUserCrontab = (content: string, user?: string): Promise<void> => runCrontab(['-'], { input: content, user }).then(() => undefined);

export default writeUserCrontab;
