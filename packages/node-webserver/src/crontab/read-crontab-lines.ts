import fs from 'fs';

/** the lines of a crontab file as they are, blank ones included so that a problem can name the line it is on */
const readCrontabLines = (file: string): string[] => fs.readFileSync(file, 'utf8').split(/\r?\n/);

export default readCrontabLines;
