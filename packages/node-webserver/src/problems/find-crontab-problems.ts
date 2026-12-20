import findMissingPaths from './find-missing-paths';
import { findCrontabLineProblem, readCrontabLines } from '../crontab';
import type { ConfigurationProblem, ServerConfig } from '../types';

/** a crontab file that is not there, or has a line that is not installed, and a platform that has no crontab */
const findCrontabProblems = (
  { crontab }: Pick<ServerConfig, 'crontab'>,
  server: string,
  platform: NodeJS.Platform = process.platform
): ConfigurationProblem[] => {
  if (typeof crontab !== 'string') return [];

  const problem = (message: string): ConfigurationProblem => ({ severity: 'error', server, setting: 'crontab', message });
  if (platform === 'win32') return [problem('is not supported on Windows, which has no crontab')];

  const missing = findMissingPaths(server, [{ setting: 'crontab', path: crontab, kind: 'file' }]);
  if (missing.length) return missing;

  return readCrontabLines(crontab).flatMap((line, index) => {
    const found = findCrontabLineProblem(line);

    return found ? [problem(`line ${index + 1} of ${crontab} ${found}`)] : [];
  });
};

export default findCrontabProblems;
