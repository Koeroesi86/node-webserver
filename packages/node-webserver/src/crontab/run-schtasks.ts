import { execFile } from 'child_process';
import { CRONTAB_TIMEOUT } from '../constants';

/** runs `schtasks`, the command line of the Task Scheduler. Rejects with what it said. */
const runSchtasks = (args: string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile('schtasks', args, { timeout: CRONTAB_TIMEOUT, windowsHide: true }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout);
      reject(new Error(`schtasks ${args[0]} failed: ${stderr.trim() || error.message}`));
    });
  });

export default runSchtasks;
