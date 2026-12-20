/** the lines of the crontab file of one server, as they are installed */
export interface CrontabSection {
  /** what the comment above the lines names the server by */
  server: string;
  lines: string[];
}

export interface CrontabInstaller {
  /** writes the block of the sections to the crontab, none takes the block out */
  install: (sections: CrontabSection[]) => Promise<void>;
  /** takes the block out for good: nothing is installed after it */
  remove: () => Promise<void>;
}

/** what one of the five time fields of a job can hold */
export interface CronField {
  min: number;
  max: number;
  /** names that stand for the numbers from `min` on */
  names?: string[];
}
