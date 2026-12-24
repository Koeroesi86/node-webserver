/** the lines of the crontab file of one server, as they are installed */
export interface CrontabSection {
  /** what the comment above the lines names the server by */
  server: string;
  lines: string[];
  /** whether the lines stay in the crontab when the server stops */
  keep?: boolean;
}

export interface CrontabInstaller {
  /** writes the block of the sections to the crontab, none takes the block out */
  install: (sections: CrontabSection[]) => Promise<void>;
  /** takes the block out for good, except the `keep` sections it is given, which stay: nothing is installed after it */
  remove: (keep?: CrontabSection[]) => Promise<void>;
}

/** what one of the five time fields of a job can hold */
export interface CronField {
  min: number;
  max: number;
  /** names that stand for the numbers from `min` on */
  names?: string[];
}

/** a job as a task of the Task Scheduler: the arguments of `schtasks /create` that say when, and what it runs */
export interface ScheduledTask {
  schedule: string[];
  command: string;
}

/** a line of a crontab file as a task, or why it cannot be one */
export type TaskTranslation = { task: ScheduledTask } | { problem: string };
