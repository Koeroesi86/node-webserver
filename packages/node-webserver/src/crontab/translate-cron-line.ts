import type { TaskTranslation } from '../types';

const NICKNAMES = new Map([
  ['@reboot', ['/sc', 'onstart']],
  ['@hourly', ['/sc', 'hourly', '/mo', '1']],
  ['@daily', ['/sc', 'daily', '/st', '00:00']],
  ['@midnight', ['/sc', 'daily', '/st', '00:00']],
  ['@weekly', ['/sc', 'weekly', '/d', 'SUN', '/st', '00:00']],
  ['@monthly', ['/sc', 'monthly', '/d', '1', '/st', '00:00']],
]);
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
/** the longest command a task takes, with the `cmd /c` before it */
const MAX_COMMAND = 261;

type Fields = string[];

const isNumber = (value: string) => /^\d+$/.test(value);
const pad = (value: string) => value.padStart(2, '0');
const toDay = (value: string) => (isNumber(value) ? DAYS[Number(value) % 7] : DAYS.find((day) => day.toLowerCase() === value.toLowerCase()));

const everyMinutes = ([minute, hour, day, , weekday]: Fields) => {
  const step = /^\*\/(\d+)$/.exec(minute)?.[1];

  return step && [hour, day, weekday].every((field) => field === '*') ? ['/sc', 'minute', '/mo', step] : undefined;
};

const hourly = ([minute, hour, day, , weekday]: Fields) =>
  isNumber(minute) && [hour, day, weekday].every((field) => field === '*') ? ['/sc', 'hourly', '/mo', '1', '/st', `00:${pad(minute)}`] : undefined;

const daily = ([minute, hour, day, , weekday]: Fields) =>
  isNumber(minute) && isNumber(hour) && day === '*' && weekday === '*' ? ['/sc', 'daily', '/st', `${pad(hour)}:${pad(minute)}`] : undefined;

const weekly = ([minute, hour, day, , weekday]: Fields) => {
  const name = toDay(weekday);

  return isNumber(minute) && isNumber(hour) && day === '*' && name ? ['/sc', 'weekly', '/d', name, '/st', `${pad(hour)}:${pad(minute)}`] : undefined;
};

const monthly = ([minute, hour, day, , weekday]: Fields) =>
  isNumber(minute) && isNumber(hour) && isNumber(day) && weekday === '*' ? ['/sc', 'monthly', '/d', day, '/st', `${pad(hour)}:${pad(minute)}`] : undefined;

const translateTime = (fields: Fields) =>
  fields[3] === '*' ? [everyMinutes, hourly, daily, weekly, monthly].map((translate) => translate(fields)).find(Boolean) : undefined;

/**
 * A job of a crontab file as a task of the Task Scheduler, or why it cannot be one: the Task Scheduler says a part of what cron does, which is every n minutes, hourly at a minute, and a
 * time on every day, on one day of the week or on one day of the month, and the nicknames but `@yearly`. Undefined for a comment and a blank line, which are no jobs.
 * The line is expected to be one that cron takes (`findCrontabLineProblem`).
 */
const translateCronLine = (line: string): TaskTranslation | undefined => {
  const content = line.trim();
  if (!content || content.startsWith('#')) return undefined;

  const words = content.split(/\s+/);
  const count = content.startsWith('@') ? 1 : 5;
  const command = content.replace(new RegExp(`^(?:\\S+\\s+){${count}}`), '');
  const schedule = count === 1 ? NICKNAMES.get(words[0]) : translateTime(words.slice(0, 5));

  if (!schedule)
    return {
      problem:
        'cannot run as a task of the Task Scheduler, which takes every n minutes, a minute of every hour, a time of every day, of one weekday or of one day of the month',
    };
  // cron reads it as a new line, a task as a percent sign
  if (command.includes('%')) return { problem: 'has a %, which cron and the Task Scheduler read differently: write the command without it' };
  if (`cmd /c ${command}`.length > MAX_COMMAND) return { problem: `has a command longer than the ${MAX_COMMAND} characters a task takes` };

  return { task: { schedule, command } };
};

export default translateCronLine;
