import findMissingPaths from './find-missing-paths';
import { findCrontabLineProblem, readCrontabLines, translateCronLine } from '../crontab';
import type { ConfigurationProblem, ServerConfig } from '../types';

/** a line that cron takes and a task of the Task Scheduler does not */
const findTaskProblem = (line: string) => {
  const translation = translateCronLine(line);

  return translation && 'problem' in translation ? translation.problem : undefined;
};

/** a crontab file that is not there, or has a line that is not installed: on Windows one that cannot be a task of the Task Scheduler */
const findCrontabProblems = (
  { crontab }: Pick<ServerConfig, 'crontab'>,
  server: string,
  platform: NodeJS.Platform = process.platform
): ConfigurationProblem[] => {
  if (typeof crontab !== 'string') return [];

  const problem = (message: string): ConfigurationProblem => ({ severity: 'error', server, setting: 'crontab', message });
  const missing = findMissingPaths(server, [{ setting: 'crontab', path: crontab, kind: 'file' }]);
  if (missing.length) return missing;

  return readCrontabLines(crontab).flatMap((line, index) => {
    const found = findCrontabLineProblem(line) ?? (platform === 'win32' ? findTaskProblem(line) : undefined);

    return found ? [problem(`line ${index + 1} of ${crontab} ${found}`)] : [];
  });
};

export default findCrontabProblems;
