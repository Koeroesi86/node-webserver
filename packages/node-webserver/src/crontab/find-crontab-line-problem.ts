import { CRONTAB_FIELDS, CRONTAB_MARKER, CRONTAB_NICKNAMES } from '../constants';
import isCronField from './is-cron-field';

const findJobProblem = (line: string): string | undefined => {
  const words = line.split(/\s+/);
  const nickname = line.startsWith('@');
  if (nickname && !CRONTAB_NICKNAMES.includes(words[0])) return `starts with ${words[0]}, which is not one of ${CRONTAB_NICKNAMES.join(', ')}`;

  const times = nickname ? 1 : CRONTAB_FIELDS.length;
  if (words.length <= times) return 'has no command after its time';
  if (nickname) return undefined;

  const wrong = CRONTAB_FIELDS.findIndex((field, index) => !isCronField(words[index], field));

  return wrong < 0 ? undefined : `has no ${CRONTAB_FIELDS[wrong].label} that cron takes: ${words[wrong]}`;
};

/** why a line of the crontab file of a server is not installed, undefined for a job, a comment and a blank line */
const findCrontabLineProblem = (line: string): string | undefined => {
  const content = line.trim();
  if (/[\0\r]/.test(content)) return 'has a control character';
  if (CRONTAB_MARKER.test(content)) return 'looks like the start or end of the block the server writes';
  if (!content || content.startsWith('#')) return undefined;
  // it would apply to everything below it, the other servers and the entries of the user included
  if (/^(\w+|"[^"]*"|'[^']*')\s*=/.test(content)) return 'sets a variable, which is not supported: set it in the command';

  return findJobProblem(content);
};

export default findCrontabLineProblem;
