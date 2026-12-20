import { execFile } from 'child_process';
import { CRONTAB_TIMEOUT } from '../constants';

/** runs the `crontab` command, for `user` when one is given, which takes root. Rejects with what it said, and the `code` of the error. */
const runCrontab = (args: string[], { input, user }: { input?: string; user?: string } = {}): Promise<string> =>
  new Promise((resolve, reject) => {
    const options = { timeout: CRONTAB_TIMEOUT, env: { ...process.env, LC_ALL: 'C' } };
    const child = execFile('crontab', [...(user ? ['-u', user] : []), ...args], options, (error, stdout, stderr) => {
      if (!error) return resolve(stdout);
      reject(Object.assign(new Error(`crontab ${args.join(' ')} failed: ${stderr.trim() || error.message}`), { code: error.code }));
    });
    // a command that ends before it read everything says why itself
    child.stdin?.on('error', () => {});
    child.stdin?.end(input);
  });

export default runCrontab;
